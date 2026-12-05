// Biblioteca El Regreso: cuentos, capítulos o cantos que la familia suma a un libro, con su resumen.
// GET ?libro=<id>: { partes: [{ id, t, r, by, date, ai }] }
// POST (requiere cuenta) { action, libro, ... }:
//   'add'      { titles: [...], kind }            suma títulos (sin resumen todavía)
//   'resumir'  { id, book, author, kind }         la IA escribe el resumen de esa parte
//   'indice'   { photo, book }                    la IA lee la foto del índice y devuelve { kind, titles } (no guarda nada)
//   'delete'   { id }                             borra una parte que cargó la misma persona
const crypto = require('node:crypto');
const { redis, HttpError, requireUser, body, handler } = require('./_lib');
const { summarizePart, readToc, enabled } = require('./_ia');

const MAX_PARTS = 150, DAILY_LIMIT = 40;
const KINDS = ['cuentos', 'relatos', 'fábulas', 'cantos', 'capitulos', 'partes'];
const key = libro => 'biblio:partes:' + libro;
const text = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const today = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const load = async libro => { try { return JSON.parse(await redis('GET', key(libro)) || '[]'); } catch { return []; } };
const save = (libro, list) => redis('SET', key(libro), JSON.stringify(list));

// Mismo tope diario que el resto de la IA de la biblioteca, para que el gasto nunca se dispare.
async function useIA(name) {
  if (!enabled()) throw new HttpError(503, 'La IA no está activada todavía: falta ANTHROPIC_API_KEY en Vercel.');
  const countKey = 'biblio:ia:' + name + ':' + today();
  const used = await redis('INCR', countKey);
  if (used === 1) await redis('EXPIRE', countKey, 2 * 86400);
  if (used > DAILY_LIMIT) throw new HttpError(429, 'Llegaste al máximo de pedidos a la IA por hoy. Probá mañana.');
}
const iaError = (label, error) => {
  console.error('IA ' + label, error.message);
  return new HttpError(502, error.message.startsWith('La ') || error.message.startsWith('Falta') ? error.message : 'La IA no respondió. Probá de nuevo en un rato.');
};

module.exports = handler(async req => {
  if (req.method === 'GET') {
    const libro = new URL(req.url, 'http://x').searchParams.get('libro') || '';
    if (!/^[a-z0-9-]{1,48}$/.test(libro)) throw new HttpError(400, 'Libro inválido.');
    return { partes: await load(libro), ia: enabled() };
  }
  if (req.method !== 'POST') throw new HttpError(405, 'Método no permitido.');
  const name = await requireUser(req);
  const data = body(req);
  const libro = String(data.libro || '');
  if (!/^[a-z0-9-]{1,48}$/.test(libro)) throw new HttpError(400, 'Libro inválido.');

  if (data.action === 'indice') {
    if (typeof data.photo !== 'string' || data.photo.length > 900_000) throw new HttpError(413, 'La foto es demasiado grande.');
    await useIA(name);
    try {
      const result = await readToc({ photo: data.photo, book: text(data.book, 160) });
      return { kind: result.kind, titles: result.titles.map(t => text(t, 160)).filter(Boolean).slice(0, MAX_PARTS) };
    } catch (error) { throw iaError('índice', error); }
  }

  const list = await load(libro);
  if (data.action === 'add') {
    const titles = (Array.isArray(data.titles) ? data.titles : []).map(t => text(t, 160)).filter(Boolean);
    if (!titles.length) throw new HttpError(400, 'Escribí el nombre del cuento o capítulo.');
    const seen = new Set(list.map(p => fold(p.t)));
    const added = [];
    for (const t of titles) {
      if (seen.has(fold(t)) || list.length >= MAX_PARTS) continue;
      seen.add(fold(t));
      const parte = { id: crypto.randomBytes(5).toString('hex'), t, r: '', k: KINDS.includes(data.kind) ? data.kind : 'partes', by: name, date: Date.now() };
      list.push(parte); added.push(parte);
    }
    await save(libro, list);
    return { partes: list, added };
  }

  const parte = list.find(p => p.id === data.id);
  if (!parte) throw new HttpError(404, 'Esa parte ya no existe.');

  if (data.action === 'delete') {
    if (parte.by !== name) throw new HttpError(403, 'Solo quien la sumó puede borrarla.');
    const rest = list.filter(p => p.id !== parte.id);
    await save(libro, rest);
    return { partes: rest };
  }

  if (data.action === 'resumir') {
    if (parte.r) return { parte };
    await useIA(name);
    let result;
    try {
      result = await summarizePart({ book: text(data.book, 160), author: text(data.author, 120), part: parte.t, kind: data.kind === 'capitulos' ? 'capitulos' : 'cuentos' });
    } catch (error) { throw iaError('parte', error); }
    if (result.usage) console.log('IA parte tokens', JSON.stringify({ in: result.usage.input_tokens, out: result.usage.output_tokens }));
    if (!result.known || !result.resumen) throw new HttpError(422, `La IA no reconoce «${parte.t}» en este libro. Revisá el nombre o escribilo como figura en el índice.`);
    // Se vuelve a leer por si otra persona sumó partes mientras la IA escribía.
    const fresh = await load(libro);
    const i = fresh.findIndex(p => p.id === parte.id);
    if (i < 0) throw new HttpError(404, 'Esa parte ya no existe.');
    fresh[i] = { ...fresh[i], r: String(result.resumen).trim().slice(0, 3000), ai: true };
    await save(libro, fresh);
    return { parte: fresh[i] };
  }
  throw new HttpError(400, 'Acción desconocida.');
});
