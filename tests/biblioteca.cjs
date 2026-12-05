// Biblioteca El Regreso: render, filtros, ficha, marcas locales y cuenta con la API en memoria.
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results'); fs.mkdirSync(shots, { recursive: true });
process.env.BIBLIO_IA_FAKE = '1'; // IA simulada: no gasta tokens
const server = require('./server.cjs').createServer();
const check = (name, ok) => { assert.ok(ok, name); console.log('PASS', name); };
const URL = 'http://127.0.0.1:4179/biblioteca-el-regreso/';

(async () => {
  await new Promise(r => server.listen(4179, '127.0.0.1', r));
  const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true });
  try {
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(URL);
    await page.waitForFunction(() => typeof biblioDebug === 'function');
    check('The app opens in the reading room', await page.locator('#viewRoom').isVisible() && await page.locator('.sala-case').count() === 2);
    await page.click('.sala-case[data-zoom="A"]');
    await page.waitForFunction(() => !document.getElementById('viewShelves').hidden);
    check('Clicking a bookcase zooms into it', await page.locator('#caseScroll .case[data-case="A"]').isVisible());
    const state = () => page.evaluate(() => biblioDebug());
    check('Catalog loads 300+ books', (await state()).total > 300);
    check('Bookcase I renders its spines', await page.locator('#caseScroll .case[data-case="A"] .book').count() > 150);

    await page.locator('#caseScroll .book[data-id="montecristo"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.locator('#caseScroll .book[data-id="montecristo"]').hover();
    await page.waitForSelector('#peek.on');
    check('Hover shows summary', (await page.textContent('#peek')).includes('Montecristo'));
    await page.locator('#caseScroll .book[data-id="montecristo"]').click();
    await page.waitForSelector('#bookDialog[open]');
    check('Summary shows in dialog', (await page.textContent('#bookDialog .summary')).length > 300);
    await page.click('#bookDialog [data-len="largo"]');
    check('Summary length can be switched', await page.getAttribute('#bookDialog [data-len="largo"]', 'aria-pressed') === 'true');
    await page.click('#bookDialog [data-mark="leido"]');
    check('Marking read updates counter', (await page.textContent('#readCount')).startsWith('1 '));
    await page.keyboard.press('Escape');
    check('Read book shows bookmark', await page.locator('#caseScroll .book[data-id="montecristo"].m-leido').count() === 1);

    await page.fill('#search', 'balmaceda');
    await page.waitForTimeout(300);
    check('Search hint offers the other bookcase', (await page.textContent('#shelfHint')).includes('Biblioteca II'));
    await page.click('[data-go="B"]');
    check('Search highlights matches', await page.locator('#caseScroll .case[data-case="B"] .book.hit').count() >= 6);
    await page.fill('#search', '');
    await page.click('.tab[data-view="catalog"]');
    await page.click('.chip[data-cat="campo"]');
    check('Category filter in catalog', (await page.locator('#catalog li').count()) === (await page.evaluate(() => Object.values(BIBLIO.books).filter(b => b.c === 'campo').length)));
    await page.click('.chip[data-cat="campo"]');
    await page.click('.tab[data-view="stats"]');
    check('Stats render', await page.locator('.bar').count() > 10);

    await page.click('#account');
    await page.fill('#username', 'lector');
    await page.fill('#password', 'regreso1');
    await page.click('#loginForm button[value=register]');
    await page.waitForFunction(() => document.getElementById('accountLabel').textContent === 'lector');
    await page.waitForTimeout(800);
    await page.reload();
    await page.waitForFunction(() => typeof biblioDebug === 'function' && biblioDebug().marks.montecristo === 'leido');
    check('Local marks move into the account and survive reload', true);
    // Rectificar con foto y sumar un libro nuevo.
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 400 } });
    await page.evaluate(() => { location.hash = '#libro/borges'; });
    await page.waitForSelector('#bookDialog[open] [data-fix]');
    await page.click('#bookDialog .note.doubt [data-fix]');
    await page.waitForSelector('#formDialog[open]');
    await page.setInputFiles('#fileInput', { name: 'lomo.png', mimeType: 'image/png', buffer: png });
    await page.waitForSelector('#photoPreview img');
    await page.fill('#aporteForm [name=title]', 'Ficciones');
    await page.click('#aporteForm [type=submit]');
    await page.waitForFunction(() => document.getElementById('bookTitle')?.textContent === 'Ficciones');
    check('Fix with photo renames the book', (await page.textContent('#bookDialog .note.fixed')).includes('lector'));
    await page.keyboard.press('Escape');
    await page.click('.new-book');
    await page.waitForSelector('#formDialog[open]');
    await page.fill('#aporteForm [name=title]', 'Operación Masacre');
    await page.fill('#aporteForm [name=author]', 'Rodolfo Walsh');
    await page.selectOption('#aporteForm [name=place]', 'B5');
    await page.setInputFiles('#camInput', { name: 'tapa.png', mimeType: 'image/png', buffer: png });
    await page.waitForSelector('#photoPreview img');
    await page.click('#aporteForm [type=submit]');
    await page.waitForFunction(() => document.getElementById('bookTitle')?.textContent === 'Operación Masacre');
    check('New book lands on the chosen shelf', await page.locator('#caseScroll .case[data-case="B"] [data-shelf="B5"] .book.is-new').count() === 1);
    await page.waitForFunction(() => document.querySelector('#bookDialog .read-time')?.textContent.includes('IA'));
    check('AI writes the summary of a new book', (await page.textContent('#bookDialog .summary')).includes('Resumen de prueba'));
    await page.keyboard.press('Escape');
    // Foto de un estante: la IA (simulada) lee los lomos, se revisan y se aplican.
    const before = await page.evaluate(() => [...document.querySelectorAll('#caseScroll [data-shelf="A1"] .book')].slice(0, 3).map(b => b.dataset.id));
    await page.click('.shelf-actions [data-shelf-photo]');
    await page.waitForSelector('#formDialog[open] #shelfForm');
    await page.selectOption('#shelfForm [name=shelf]', 'A1');
    await page.setInputFiles('#fileInput', { name: 'estante.png', mimeType: 'image/png', buffer: png });
    await page.waitForSelector('#photoPreview img');
    await page.click('[data-shelf-analyze]');
    await page.waitForSelector('.spine-row.k-new');
    check('Shelf photo is read into a review list', await page.locator('#shelfReview .spine-row').count() === 4);
    await page.click('[data-shelf-apply]');
    await page.waitForFunction(() => !document.getElementById('formDialog').open);
    const after = await page.evaluate(() => [...document.querySelectorAll('#caseScroll [data-shelf="A1"] .book')].slice(0, 4).map(b => b.dataset.id));
    check('Shelf is reordered as in the photo', after[0] === before[2] && after[2] === before[0]);
    check('New book from the shelf photo is added', after[3].startsWith('n-'));
    const fresh = await browser.newPage();
    await fresh.goto(URL + '#B');
    await fresh.waitForFunction(() => typeof biblioDebug === 'function' && biblioDebug().aportes === 4);
    check('Aportes are shared with other visitors', await fresh.locator('#caseScroll .book.is-new').count() === 2);
    await fresh.close();
    const other = await browser.newPage();
    await other.goto(URL + '#libro/montecristo');
    await other.waitForSelector('#bookDialog[open]');
    check('Book links open the dialog', (await other.textContent('#bookTitle')).includes('Montecristo'));
    await other.close();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(URL + '#A');
    await page.waitForTimeout(400);
    check('Bottom nav on mobile', await page.locator('.bottom-nav').isVisible());
    await page.locator('#caseScroll .book[data-id="quijote"]').click();
    await page.waitForSelector('#bookDialog[open]');
    check('Mobile sheet fills the screen', await page.evaluate(() => document.getElementById('bookDialog').getBoundingClientRect().height > innerHeight * .85));
    await page.screenshot({ path: path.join(shots, 'biblioteca-mobile-ficha.png') });
    await page.keyboard.press('Escape');
    check('No page-level horizontal overflow on mobile', await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    await page.screenshot({ path: path.join(shots, 'biblioteca-mobile.png') });
    check('No uncaught errors', errors.length === 0);

    // Tablets y celulares viejos (Safari/iOS < 15.4): sin <dialog> ni e.submitter, la ficha y la cuenta tienen que andar igual.
    const old = await browser.newPage({ viewport: { width: 810, height: 1080 }, hasTouch: true });
    const oldErrors = [];
    old.on('pageerror', e => oldErrors.push(e.message));
    await old.addInitScript(() => { delete window.HTMLDialogElement; Object.defineProperty(SubmitEvent.prototype, 'submitter', { get() { return undefined; } }); });
    await old.goto(URL + '#A');
    await old.waitForFunction(() => typeof biblioDebug === 'function');
    await old.locator('#caseScroll .book[data-id="quijote"]').scrollIntoViewIfNeeded();
    await old.locator('#caseScroll .book[data-id="quijote"]').tap();
    await old.waitForSelector('#bookDialog[open]');
    await old.click('#bookDialog [data-mark="leido"]');
    await old.click('#bookDialog .close');
    check('Old browsers without <dialog> open and close the book', !(await old.evaluate(() => document.getElementById('bookDialog').open)) && (await old.textContent('#readCount')).startsWith('1 '));
    await old.click('#account');
    await old.fill('#username', 'tableta');
    await old.fill('#password', 'regreso1');
    await old.click('#loginForm button[value=register]');
    await old.waitForFunction(() => document.getElementById('accountLabel').textContent === 'tableta');
    check('Old browsers can create an account', oldErrors.length === 0);
    // Sintaxis que entienden Safari 12.2+ y Chrome 73+ (sin ?. ni ??): si no, en esos equipos no anda ningún clic.
    const acorn = require('acorn');
    for (const f of ['app.js', 'decor.js']) acorn.parse(fs.readFileSync(path.join(root, 'biblioteca-el-regreso', f), 'utf8'), { ecmaVersion: 2019 });
    check('Scripts run on older phones and tablets (ES2019)', true);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
