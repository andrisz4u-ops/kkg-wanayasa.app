/**
 * Centralized Kurikulum Merdeka SD Terminology Sanitizer
 * Menyeragamkan istilah "Peserta Didik" / "Siswa" -> "Murid" dan "LKPD" -> "LKM"
 * sesuai kebijakan nomenklatur Kemendikdasmen, tanpa merusak URL, SVG, kode,
 * atau kutipan judul peraturan resmi (`dasar_hukum`).
 */

const DEFAULT_SKIP_KEYS = new Set<string>([
  'url',
  'src',
  'href',
  'svg',
  'dataUri',
  'data_uri',
  'kop_surat_url',
  'logo_url',
  'pemda_logo_url',
  'foto_url',
  'image',
  'gambar',
  'svgStimulus',
  'visual',
  'visual_stimulus',
  'dasar_hukum',
  'regulasi',
  'meta',
  '_meta',
  '_ai_meta',
  '_persistence',
  '_audit',
  '_generation',
]);

export function sanitizeMuridString(text: string): string {
  if (!text || typeof text !== 'string') return text;
  // Jangan sentuh URL, data URI, atau markup SVG mentah
  if (/^(?:https?:|data:|\/static\/|<svg\b)/i.test(text.trim())) {
    return text;
  }

  return text
    .replace(/lembar\s+kerja\s+peserta\s+didik\s*\((?:lkpd|lkm)\)/gi, 'Lembar Kerja Murid (LKM)')
    .replace(/lembar\s+kerja\s+peserta\s+didik/gi, 'Lembar Kerja Murid')
    .replace(/lembar\s+kerja\s+siswa\s*\((?:lkpd|lks|lkm)\)/gi, 'Lembar Kerja Murid (LKM)')
    .replace(/lembar\s+kerja\s+siswa/gi, 'Lembar Kerja Murid')
    .replace(/\bLKPD\b/g, 'LKM')
    .replace(/\blkpd\b/g, 'lkm')
    .replace(/peserta\s+didik/gi, (match) => {
      if (match === 'PESERTA DIDIK') return 'MURID';
      if (match === 'peserta didik') return 'murid';
      return 'Murid';
    })
    .replace(/\bSISWA\b/g, 'MURID')
    .replace(/\bSiswa\b/g, 'Murid')
    .replace(/\bsiswa\b/g, 'murid');
}

export function sanitizeMuridTerminology<T>(
  data: T,
  options?: { skipKeys?: Set<string> }
): T {
  const skipKeys = options?.skipKeys || DEFAULT_SKIP_KEYS;

  const walk = (value: any): any => {
    if (typeof value === 'string') {
      return sanitizeMuridString(value);
    }
    if (Array.isArray(value)) {
      return value.map(walk);
    }
    if (value && typeof value === 'object') {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(value)) {
        if (skipKeys.has(k)) {
          out[k] = v;
        } else {
          out[k] = walk(v);
        }
      }
      return out;
    }
    return value;
  };

  return walk(data) as T;
}
