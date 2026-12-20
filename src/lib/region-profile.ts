/**
 * Regional Curriculum & Calendar Nationalization Helper
 * Decouples Purwakarta-specific subjects/regulations from generic national deployments (`region_profile = 'custom'`).
 */

export interface RegionalSubjectOption {
  value: string;
  label: string;
}

export interface RegionalProfileSummary {
  profile: 'purwakarta' | 'custom';
  kabupaten: string;
  muatanLokal: RegionalSubjectOption[];
  usesPurwakartaRegulations: boolean;
}

export const PURWAKARTA_MUATAN_LOKAL: RegionalSubjectOption[] = [
  { value: 'B.Sunda', label: 'Bahasa Sunda (Mulok)' },
  { value: 'Tatanen di Bale Atikan', label: 'Tatanen di Bale Atikan (TdBA)' },
  { value: 'AKPK', label: 'AKPK Purwakarta' },
];

export const DEFAULT_NATIONAL_MUATAN_LOKAL: RegionalSubjectOption[] = [
  { value: 'Muatan Lokal', label: 'Muatan Lokal Daerah' },
];

export function parseMuatanLokalList(raw?: string | null): RegionalSubjectOption[] {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return [];
  const seen = new Set<string>();
  const items: RegionalSubjectOption[] = [];
  for (const part of cleaned.split(/[\n,;]+/)) {
    const label = part.trim().slice(0, 80);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ value: label, label });
    if (items.length >= 10) break;
  }
  return items;
}

export function isPurwakartaRegion(kotaOrKabupaten?: string | null, regionProfile?: string | null): boolean {
  if (regionProfile === 'custom') return false;
  if (regionProfile === 'purwakarta') return true;
  const cleaned = String(kotaOrKabupaten || '').trim();
  if (!cleaned) return false;
  return /purwakarta/i.test(cleaned);
}

export function formatPemerintahLabel(kabupaten?: string | null): string {
  const cleaned = String(kabupaten || '').trim();
  if (!cleaned) return '';
  if (/^pemerintah\b/i.test(cleaned)) return cleaned;
  if (/^(kabupaten|kota)\b/i.test(cleaned)) return `Pemerintah ${cleaned}`;
  return `Pemerintah Kabupaten ${cleaned}`;
}

export function resolveRegionalProfile(settings: Record<string, string | undefined>): RegionalProfileSummary {
  const isPwk = settings?.region_profile === 'purwakarta';
  const customMulok = parseMuatanLokalList(settings?.muatan_lokal_list);
  return {
    profile: isPwk ? 'purwakarta' : 'custom',
    kabupaten: String(settings?.kabupaten || (isPwk ? 'Purwakarta' : '')).trim(),
    muatanLokal: isPwk
      ? [...PURWAKARTA_MUATAN_LOKAL, ...customMulok]
      : (customMulok.length ? customMulok : DEFAULT_NATIONAL_MUATAN_LOKAL),
    usesPurwakartaRegulations: isPwk,
  };
}
