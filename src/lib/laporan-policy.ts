export const LAPORAN_STATUSES = ['draft', 'final'] as const;
export type LaporanStatus = typeof LAPORAN_STATUSES[number];

const LAPORAN_MANAGER_ROLES = new Set(['super_admin', 'admin', 'operator', 'ketua_kkg']);

function resolveEffectiveRole(user: { role?: string; role_extended?: string | null }): string {
  return String(user.role_extended || user.role || 'user').toLowerCase();
}

export function isLaporanStatus(value: unknown): value is LaporanStatus {
  return typeof value === 'string' && (LAPORAN_STATUSES as readonly string[]).includes(value);
}

export function canAccessLaporan(
  user: { id: number | string; role: string; role_extended?: string | null },
  ownerId: number | string
): boolean {
  const effectiveRole = resolveEffectiveRole(user);
  return LAPORAN_MANAGER_ROLES.has(effectiveRole)
    || LAPORAN_MANAGER_ROLES.has(String(user.role || '').toLowerCase())
    || String(user.id) === String(ownerId);
}

export function canListAllLaporan(user: { role: string; role_extended?: string | null }): boolean {
  const effectiveRole = resolveEffectiveRole(user);
  return LAPORAN_MANAGER_ROLES.has(effectiveRole)
    || LAPORAN_MANAGER_ROLES.has(String(user.role || '').toLowerCase());
}
