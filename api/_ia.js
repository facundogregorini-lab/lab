// IA de la Biblioteca El Regreso: lee la foto de un libro y escribe sus dos resúmenes.
// Usa el modelo más económico de Anthropic con el esfuerzo más bajo. Se activa solo si existe ANTHROPIC_API_KEY.
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = (process.env.BIBLIO_IA_MODEL || 'claude-haiku-5-5').trim();
const enabled = () => Boolean((process.env.ANTHROPIC_API_KEY || '').trim()) || process.env.BIBLIO_IA_FAKE === '1';

const CATEGORIES = ['clasicos', 'aventura', 'latam', 'infantil', 'filosofia', 'biografias', 'hist-arg', 'hist-mundial', 'patagonia', 'politica', 'economia', 'desarrollo', 'psicologia', 'ciencia', 'campo', 'religion'];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'author', 'year', 'category', 'confident', 'corto', 'largo'],
  properties: {
    title: { type: 'string', description: 'Título del libro tal como se publica en español.' },
    author: { type: 'string', description: 'Autor o autores. Vacío si no se sabe.' },
    year: { anyOf: [{ type: 'integer' }, { type: 'null' }], description: 'Año de publicación original, negativo para a. C.; null si no se sabe.' },
    category: { type: 'string', enum: CATEGORIES },
    confident: { type: 'boolean', description: 'true solo si la foto o los datos identifican el libro sin dudas.' },
    corto: { type: 'string', description: 'Resumen de 350 a 420 palabras, 3 o 4 párrafos separados por una línea en blanco.' },
    largo: { type: 'string', description: 'Resumen de 950 a 1150 palabras, 7 a 10 párrafos separados por una línea en blanco.' },
  },
};

// Fijo para que la caché de prompts lo reutilice entre pedidos.
const SYSTEM = `Catalogás los libros de la biblioteca de una familia en un campo de la provincia de Buenos Aires, Argentina.
Recibís, cuando la hay, la foto del lomo o de la tapa de un libro, y los datos que escribió alguien de la familia.
1. Identificá el libro. Si la foto contradice lo escrito, confiá en la foto. Si no se lee bien, usá lo escrito.
2. Escribí dos resúmenes en español rioplatense neutro, cálido y de calidad editorial, sin markdown ni listas:
   - "corto": 350 a 420 palabras (2 minutos de lectura).
   - "largo": 950 a 1150 palabras (7 minutos): el autor y su contexto, de qué trata, ideas o personajes centrales, temas, influencia, y para quién es y por qué leerlo hoy.
   No reveles el final de novelas ni policiales. Si el libro se vincula con la Argentina, el campo o la Patagonia, destacalo.
3. Precisión ante todo: no inventes fechas, premios, citas ni tramas. Si no reconocés el libro con seguridad, poné confident=false, escribí con cautela sobre el tema general y decí en una frase que el contenido está por confirmar.`;

function fake(input) {
  const p = 'Resumen de prueba generado sin conexión a la IA. '.repeat(8).trim();
  return { title: input.title || 'Libro identificado', author: input.author || 'Autor identificado', year: null, category: input.category || 'clasicos', confident: true, corto: `${p}\n\n${p}`, largo: `${p}\n\n${p}\n\n${p}` };
}

// input: { photo (data URL o null), title, author, note, category }
async function analyze(input) {
  if (process.env.BIBLIO_IA_FAKE === '1') return { ...fake(input), model: 'fake', usage: null };
  const client = new Anthropic();
  const content = [];
  const match = /^data:(image\/(?:jpeg|webp));base64,(.+)$/.exec(input.photo || '');
  if (match) content.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
  content.push({ type: 'text', text: [
    match ? 'Foto adjunta.' : 'No hay foto.',
    `Título escrito: ${input.title || '(vacío)'}`,
    `Autor escrito: ${input.author || '(vacío)'}`,
    input.category ? `Categoría elegida: ${input.category}` : '',
    input.note ? `Comentario: ${input.note}` : '',
  ].filter(Boolean).join('\n') });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 8000,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason === 'refusal') throw new Error('La IA no pudo procesar este libro.');
  if (response.stop_reason === 'max_tokens') throw new Error('La respuesta de la IA quedó cortada.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const data = JSON.parse(text);
  if (!CATEGORIES.includes(data.category)) data.category = input.category || 'clasicos';
  return { ...data, model: response.model, usage: response.usage };
}

// ---------- Foto de un estante: leer los lomos en orden y reconocerlos en el catálogo ----------
const SHELF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['spines'],
  properties: {
    spines: {
      type: 'array',
      description: 'Lomos visibles, de izquierda a derecha.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'author', 'match', 'confidence'],
        properties: {
          title: { type: 'string', description: 'Título leído en el lomo (o el del catálogo si coincide).' },
          author: { type: 'string', description: 'Autor leído; vacío si no se ve.' },
          match: { type: 'string', description: 'id del catálogo que corresponde a este lomo, o vacío si no está en el catálogo.' },
          confidence: { type: 'string', enum: ['alta', 'media', 'baja'] },
        },
      },
    },
  },
};

const SHELF_SYSTEM = `Leés fotos de estantes de la biblioteca de una familia argentina.
Listá TODOS los lomos de libros visibles, en orden de izquierda a derecha, sin saltear ninguno.
Para cada lomo, buscá en el catálogo (líneas "id | título | autor") el libro que corresponde y poné su id en "match".
Si un lomo no está en el catálogo, dejá "match" vacío y escribí el título y autor que se leen.
No inventes: si un lomo no se lee, poné lo que se vea con confidence "baja". Ignorá adornos, estatuas y objetos que no sean libros.`;

// catalog: [{ id, t, a }], shelfIds: ids que hoy están en ese estante (van primero para ayudar a la IA)
async function analyzeShelf({ photo, catalog, shelfIds }) {
  const match = /^data:(image\/(?:jpeg|webp));base64,(.+)$/.exec(photo || '');
  if (!match) throw new Error('Falta la foto del estante.');
  if (process.env.BIBLIO_IA_FAKE === '1') {
    const here = shelfIds.slice(0, 3).reverse().map(id => catalog.find(b => b.id === id)).filter(Boolean);
    return { spines: [...here.map(b => ({ title: b.t, author: b.a, match: b.id, confidence: 'alta' })), { title: 'El Eternauta', author: 'Héctor G. Oesterheld', match: '', confidence: 'media' }], model: 'fake', usage: null };
  }
  const inShelf = new Set(shelfIds);
  const lines = [...catalog.filter(b => inShelf.has(b.id)), ...catalog.filter(b => !inShelf.has(b.id))].map(b => `${b.id} | ${b.t} | ${b.a}`);
  const client = new Anthropic();
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 12000,
    system: [{ type: 'text', text: SHELF_SYSTEM }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SHELF_SCHEMA } },
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } },
      { type: 'text', text: `Catálogo (primero los libros que hoy figuran en este estante):\n${lines.join('\n')}` },
    ] }],
  });
  if (response.stop_reason === 'refusal') throw new Error('La IA no pudo procesar la foto.');
  if (response.stop_reason === 'max_tokens') throw new Error('La respuesta de la IA quedó cortada: probá con una foto de menos libros.');
  const data = JSON.parse(response.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  const ids = new Set(catalog.map(b => b.id));
  for (const sp of data.spines) if (!ids.has(sp.match)) sp.match = '';
  return { spines: data.spines, model: response.model, usage: response.usage };
}

// ---------- Partes de un libro: resumen de un cuento o capítulo, y lectura de la foto del índice ----------
const PART_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['known', 'title', 'resumen'],
  properties: {
    known: { type: 'boolean', description: 'true solo si sabés con seguridad de qué trata esa parte de ese libro.' },
    title: { type: 'string', description: 'Nombre correcto de la parte en español (por ejemplo, el título del cuento).' },
    resumen: { type: 'string', description: 'Resumen de 110 a 180 palabras, uno o dos párrafos separados por una línea en blanco. Vacío si known es false.' },
  },
};
const PART_SYSTEM = `Escribís resúmenes de partes de libros (un cuento de una antología, un capítulo, un canto) para la biblioteca de una familia argentina.
Español rioplatense neutro, cálido y claro, sin markdown ni listas. 110 a 180 palabras: de qué trata esa parte, sus personajes o ideas centrales y por qué vale la pena.
No reveles el giro final de cuentos de misterio, terror o policiales.
Precisión ante todo: si no reconocés esa parte en ese libro con seguridad, poné known=false y dejá el resumen vacío. Nunca inventes una trama.`;

// input: { book, author, part, kind }
async function summarizePart(input) {
  if (process.env.BIBLIO_IA_FAKE === '1') return { known: true, title: input.part, resumen: `Resumen de prueba de «${input.part}», generado sin conexión a la IA.`, model: 'fake', usage: null };
  const client = new Anthropic();
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system: [{ type: 'text', text: PART_SYSTEM }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: PART_SCHEMA } },
    messages: [{ role: 'user', content: `Libro: ${input.book}\nAutor: ${input.author || '(sin dato)'}\n${input.kind === 'capitulos' ? 'Capítulo' : 'Parte'}: ${input.part}` }],
  });
  if (response.stop_reason === 'refusal') throw new Error('La IA no pudo resumir esa parte.');
  if (response.stop_reason === 'max_tokens') throw new Error('La respuesta de la IA quedó cortada.');
  const data = JSON.parse(response.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  return { ...data, model: response.model, usage: response.usage };
}

const TOC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'titles'],
  properties: {
    kind: { type: 'string', enum: ['cuentos', 'capitulos', 'partes'], description: 'cuentos si es una antología de relatos; capitulos si es una obra dividida en capítulos.' },
    titles: { type: 'array', items: { type: 'string' }, description: 'Títulos del índice, en orden, sin números de página.' },
  },
};
const TOC_SYSTEM = `Leés la foto del índice de un libro. Devolvé los títulos de los cuentos, capítulos o partes en el orden en que aparecen.
Sacá los números de página y la numeración decorativa, pero conservá "Capítulo 3", "Canto II" o similares si son el único título.
Ignorá prólogos, notas, bibliografía e índices propios. No inventes títulos: si una línea no se lee, salteala.`;

async function readToc({ photo, book }) {
  const match = /^data:(image\/(?:jpeg|webp));base64,(.+)$/.exec(photo || '');
  if (!match) throw new Error('Falta la foto del índice.');
  if (process.env.BIBLIO_IA_FAKE === '1') return { kind: 'cuentos', titles: ['El sastrecillo valiente', 'Los músicos de Bremen'], model: 'fake', usage: null };
  const client = new Anthropic();
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 6000,
    system: [{ type: 'text', text: TOC_SYSTEM }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: TOC_SCHEMA } },
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } },
      { type: 'text', text: `Índice del libro «${book}».` },
    ] }],
  });
  if (response.stop_reason === 'refusal') throw new Error('La IA no pudo leer la foto.');
  if (response.stop_reason === 'max_tokens') throw new Error('La respuesta de la IA quedó cortada: probá con una foto de una sola página.');
  const data = JSON.parse(response.content.filter(b => b.type === 'text').map(b => b.text).join(''));
  return { ...data, model: response.model, usage: response.usage };
}

module.exports = { analyze, analyzeShelf, summarizePart, readToc, enabled, MODEL };
