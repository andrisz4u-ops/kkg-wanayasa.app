import { VISUAL_RENDERER_REGISTRY, type VisualRendererFn } from './visual-engine';
import { getVisualCatalog } from './visuals/catalog';

export type AssessmentVisualSpec = { type: string; params: Record<string, any>; caption?: string };

type ParamSchema =
  | { kind: 'text' | 'number' | 'boolean' }
  | { kind: 'array'; item: ParamSchema }
  | { kind: 'object'; fields: Record<string, ParamSchema> }
  | { kind: 'enum'; values: readonly string[] }
  | { kind: 'oneOf'; variants: readonly ParamSchema[] };

const TEXT: ParamSchema = { kind: 'text' };
const NUMBER: ParamSchema = { kind: 'number' };
const BOOLEAN: ParamSchema = { kind: 'boolean' };
const UNSAFE_KEY = /(?:url|uri|svg|script|href|src|html|xml|image|gambar|^on|^__proto__$|^constructor$|^prototype$)/i;

// These fields are renderer contracts absent from the catalog examples. Keep
// supplements explicit: registry membership never permits arbitrary parameters.
const SUPPLEMENTAL_SCHEMAS: Record<string, Record<string, ParamSchema>> = {
  perisai_pancasila: {
    sila: { kind: 'oneOf', variants: [NUMBER, TEXT] },
    pointer: TEXT,
    showAll: BOOLEAN,
  },
  pola_warna: {
    pola: { kind: 'array', item: TEXT },
    bentuk: { kind: 'enum', values: ['lingkaran', 'kotak'] },
    label: TEXT,
  },
  perangkat_komputer: { pointer: TEXT, label: TEXT },
  // Explicit bounded schemas for legacy uncatalogued SMP/SMA renderers kept in
  // VISUAL_RENDERER_REGISTRY for backwards-compatible reloading of archived exams.
  diagram_venn: { judul: TEXT, labelA: TEXT, labelB: TEXT, aSaja: NUMBER, irisan: NUMBER, bSaja: NUMBER, label: TEXT },
  vili_usus: { pointer: TEXT, label: TEXT },
  lambung_detail: { pointer: TEXT, label: TEXT },
  alveolus: { pointer: TEXT, label: TEXT },
  jangka_sorong: { utama: NUMBER, nonius: NUMBER, label: TEXT },
  gelas_erlenmeyer: { volume: NUMBER, max: NUMBER, label: TEXT },
  dinamometer_pegas: { newton: NUMBER, label: TEXT },
  lingkaran_tembereng: { r: NUMBER, sudut: NUMBER, label: TEXT },
  transformasi_refleksi: { sumbu: TEXT, label: TEXT },
  transformasi_translasi: { dx: NUMBER, dy: NUMBER, label: TEXT },
  sempoa_abakus: { nilai: TEXT, label: TEXT },
  perkalian_lattice: { num1: NUMBER, num2: NUMBER, label: TEXT },
  dot_plot: { label: TEXT },
  tabel_kontingensi: { label: TEXT },
  papan_galton_peluang: { label: TEXT },
  kartu_peluang: { label: TEXT },
  sel_hewan_tumbuhan: { pointer: TEXT, label: TEXT },
  lapisan_tanah: { pointer: TEXT, label: TEXT },
  kaca_pembesar_lup: { pointer: TEXT, label: TEXT },
  pemuaian_bimetal: { kondisi: TEXT, label: TEXT },
  gelombang_bunyi: { pointer: TEXT, label: TEXT },
  siklus_batuan: { pointer: TEXT, label: TEXT },
  trias_politika: { pointer: TEXT, cabang: TEXT, label: TEXT },
  rambu_bahaya_lab: { pointer: TEXT, label: TEXT },
  sudut_berpelurus_berpenyiku: { tipe: TEXT, label: TEXT },
  garis_sejajar_transversal: { pointer: TEXT, label: TEXT },
  teorema_pythagoras: { a: NUMBER, b: NUMBER, label: TEXT },
  juring_busur_lingkaran: { r: NUMBER, sudut: NUMBER, unit: TEXT, label: TEXT },
  segitiga_pascal: { label: TEXT },
  skala_termometer_komparasi: { suhuC: NUMBER, pointer: TEXT, label: TEXT },
  diagram_batang_daun: { label: TEXT },
  diagram_box_plot: { min: NUMBER, q1: NUMBER, q2: NUMBER, q3: NUMBER, max: NUMBER, label: TEXT },
  pohon_peluang: { label: TEXT },
  daur_hidup_kupu_detail: { pointer: TEXT, label: TEXT },
  bagian_batang_dikotil_monokotil: { pointer: TEXT, label: TEXT },
  bagian_daun_anatomi: { pointer: TEXT, label: TEXT },
  alat_ekskresi_ginjal: { pointer: TEXT, label: TEXT },
  piramida_penduduk: { pointer: TEXT, label: TEXT },
  sudut_luar_segitiga: { a: NUMBER, b: NUMBER, sudutA: NUMBER, sudutB: NUMBER, label: TEXT },
  diagram_sankey_energi: { input: NUMBER, berguna: NUMBER, terbuang: NUMBER, label: TEXT },
  diagram_alur_logika_gerbang: { pointer: TEXT, label: TEXT },
  operasi_pecahan_visual: { penyebut: NUMBER, penyebut1: NUMBER, penyebut2: NUMBER, pembilang1: NUMBER, pembilang2: NUMBER, operasi: TEXT, label: TEXT },
  // Supplemental dual-alias schemas for full 200/200 dynamic SD renderers
  timbangan_digital: { massa: NUMBER, massaGram: NUMBER, unit: TEXT, label: TEXT },
  meteran_gulung: { panjang: NUMBER, panjangCm: NUMBER, unit: TEXT, label: TEXT },
  neraca_pasar: { bebanKg: NUMBER, anakKg: NUMBER, anakTimbangan: { kind: 'array', item: NUMBER }, labelBenda: TEXT, label: TEXT },
  keliling_gabungan: { p: NUMBER, l: NUMBER, panjang: NUMBER, lebar: NUMBER, unit: TEXT, label: TEXT },
  segi_enam_beraturan: { s: NUMBER, sisi: NUMBER, unit: TEXT, label: TEXT },
  luas_permukaan_gabungan: { s: NUMBER, tLimas: NUMBER, p: NUMBER, l: NUMBER, t: NUMBER, unit: TEXT, label: TEXT },
  koordinat_poligon: { bentuk: TEXT, label: TEXT },
  tabel_turus: { kategoriLabel: TEXT, targetIndex: NUMBER, data: { kind: 'array', item: { kind: 'object', fields: { label: TEXT, count: NUMBER, targetField: TEXT } } } },
  jam_digital_komparasi: { jam: NUMBER, menit: NUMBER, jamAwal: TEXT, jamAkhir: TEXT, label: TEXT },
  jaring_limas_segiempat: { sisiAlas: NUMBER, tinggiSegitiga: NUMBER, unit: TEXT, target: TEXT, label: TEXT },
  jaring_limas_segitiga: { unit: TEXT, target: TEXT, label: TEXT },
  jaring_prisma_segitiga: { unit: TEXT, target: TEXT, label: TEXT },
  pesawat_sederhana_roda_berporos: { R: NUMBER, r: NUMBER, pointer: TEXT, label: TEXT },
  grid_maze_koding: { perintah: { kind: 'array', item: TEXT }, pola: NUMBER, targetStep: NUMBER, label: TEXT },
};

function record(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function schemaFromSample(sample: unknown): ParamSchema | undefined {
  if (typeof sample === 'string') return TEXT;
  if (typeof sample === 'number') return NUMBER;
  if (typeof sample === 'boolean') return BOOLEAN;
  if (Array.isArray(sample)) {
    const item = schemaFromSample(sample[0]);
    return item ? { kind: 'array', item } : undefined;
  }
  if (!record(sample)) return undefined;
  const fields: Record<string, ParamSchema> = {};
  for (const [key, value] of Object.entries(sample)) {
    if (UNSAFE_KEY.test(key)) continue;
    const schema = schemaFromSample(value);
    if (schema) fields[key] = schema;
  }
  return { kind: 'object', fields };
}

const schemasByRenderer = new Map<VisualRendererFn, Record<string, ParamSchema>>();
for (const item of getVisualCatalog()) {
  if (!Object.prototype.hasOwnProperty.call(VISUAL_RENDERER_REGISTRY, item.id)) continue;
  const schema = schemaFromSample(item.sampleParams);
  if (schema?.kind === 'object') schemasByRenderer.set(VISUAL_RENDERER_REGISTRY[item.id].render, schema.fields);
}
for (const [type, fields] of Object.entries(SUPPLEMENTAL_SCHEMAS)) {
  if (!Object.prototype.hasOwnProperty.call(VISUAL_RENDERER_REGISTRY, type)) continue;
  const renderer = VISUAL_RENDERER_REGISTRY[type].render;
  schemasByRenderer.set(renderer, { ...schemasByRenderer.get(renderer), ...fields });
}

function safeText(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 120) return undefined;
  const text = value.trim();
  if (!text || /(?:https?:|data:|blob:|javascript:|vbscript:|file:|ftp:|www\.|\/\/|[<>]|\b[a-z0-9-]+\.[a-z]{2,}(?:[:/]|\b)|\bon\w+\s*=)/i.test(text)) return undefined;
  if ([...text].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return undefined;
  return text;
}

function sanitizeValue(value: unknown, schema: ParamSchema, depth = 0): any {
  if (depth > 5) return undefined;
  switch (schema.kind) {
    case 'text': return safeText(value);
    case 'boolean': return typeof value === 'boolean' ? value : undefined;
    case 'number': {
      // Only declared numeric fields accept decimal strings. Do not coerce
      // booleans, blank strings, objects, hex, URLs, or free-text labels.
      let number = value;
      if (typeof number === 'string') {
        if (number.length > 120 || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(number.trim())) return undefined;
        number = Number(number.trim());
      }
      return typeof number === 'number' && Number.isFinite(number) && Math.abs(number) <= 1_000_000 ? number : undefined;
    }
    case 'enum': {
      const text = safeText(value);
      return text !== undefined && schema.values.includes(text) ? text : undefined;
    }
    case 'oneOf': {
      for (const variant of schema.variants) {
        const clean = sanitizeValue(value, variant, depth);
        if (clean !== undefined) return clean;
      }
      return undefined;
    }
    case 'array': {
      if (!Array.isArray(value) || value.length > 64) return undefined;
      const clean = Array.from(value, item => sanitizeValue(item, schema.item, depth + 1));
      return clean.some(item => item === undefined) ? undefined : clean;
    }
    case 'object': {
      if (!record(value)) return undefined;
      const clean: Record<string, any> = {};
      // Iterate the bounded schema, not untrusted keys or inherited properties.
      for (const [key, child] of Object.entries(schema.fields)) {
        if (UNSAFE_KEY.test(key) || !Object.prototype.hasOwnProperty.call(value, key)) continue;
        const sanitized = sanitizeValue(value[key], child, depth + 1);
        if (sanitized !== undefined) clean[key] = sanitized;
      }
      return clean;
    }
  }
}

/** A bounded renderer input, never a claim that supplied SVG bytes are trusted. */
export function validatedAssessmentVisualSpec(value: unknown): AssessmentVisualSpec | null {
  if (!record(value) || typeof value.type !== 'string' || value.type.length > 120) return null;
  const type = value.type.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(VISUAL_RENDERER_REGISTRY, type)) return null;
  // Aliases share a schema only when they share the exact renderer function.
  const fields = schemasByRenderer.get(VISUAL_RENDERER_REGISTRY[type].render);
  if (!fields) return null;
  const params = sanitizeValue(record(value.params) ? value.params : {}, { kind: 'object', fields });
  const caption = safeText(value.caption);
  // Retain the registered alias: some aliases have distinct accessible titles.
  const spec = { type, params, ...(caption ? { caption } : {}) };
  return JSON.stringify(spec).length <= 8_192 ? spec : null;
}
