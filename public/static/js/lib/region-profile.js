/**
 * Frontend Regional Curriculum & City Resolver
 * Ensures non-Purwakarta KKG installations automatically hide Purwakarta-only subjects/defaults
 * and show configured Muatan Lokal + organization Kabupaten/Kota.
 */
import { state } from '../state.js';
import { escapeHtml } from '../utils.js';

const PURWAKARTA_SUBJECTS = [
  { value: 'B.Sunda', label: 'Bahasa Sunda (Mulok)' },
  { value: 'Tatanen di Bale Atikan', label: 'Tatanen di Bale Atikan (TdBA)' },
  { value: 'AKPK', label: 'AKPK Purwakarta' },
];

function getOrgSettings(overrideSettings) {
  return overrideSettings || state?.settings || (typeof window !== 'undefined' ? window.__KKG_ORGANIZATION__ : null) || {};
}

export function isPurwakartaRegion(overrideSettings) {
  const s = getOrgSettings(overrideSettings);
  if (s.region_profile === 'custom') return false;
  if (s.region_profile === 'purwakarta') return true;
  const kab = String(s.kabupaten || '').trim().toLowerCase();
  if (!kab) return true;
  return kab.includes('purwakarta');
}

export function getRegionalMuatanLokal(overrideSettings) {
  const s = getOrgSettings(overrideSettings);
  const customRaw = String(s.muatan_lokal_list || '').trim();
  const customItems = [];
  if (customRaw) {
    const seen = new Set();
    for (const part of customRaw.split(/[\n,;]+/)) {
      const label = part.trim().slice(0, 80);
      if (!label || seen.has(label.toLowerCase())) continue;
      seen.add(label.toLowerCase());
      customItems.push({ value: label, label });
      if (customItems.length >= 10) break;
    }
  }
  if (isPurwakartaRegion(s)) {
    return [...PURWAKARTA_SUBJECTS, ...customItems];
  }
  return customItems.length ? customItems : [{ value: 'Muatan Lokal', label: 'Muatan Lokal Daerah' }];
}

export function renderMuatanLokalOptions(selected = '', overrideSettings) {
  const list = getRegionalMuatanLokal(overrideSettings);
  return list.map(item =>
    `<option value="${escapeHtml(item.value)}"${selected === item.value ? ' selected' : ''}>${escapeHtml(item.label)}</option>`
  ).join('\n');
}

export function getDefaultOrganizationCity(overrideSettings) {
  const s = getOrgSettings(overrideSettings);
  return String(s.kabupaten || s.kecamatan || (isPurwakartaRegion(s) ? 'Purwakarta' : '')).trim();
}
