/**
 * Role-Based Access Control (RBAC) & Permissions Library
 * Enterprise Permission Matrix for KKG and School Leaders
 */

export type UserRole = 'super_admin' | 'admin' | 'operator' | 'ketua_kkg' | 'pengawas' | 'kepala_sekolah' | 'user';

export const PERMISSIONS = {
  // Generator AI (Always preserved and locked)
  RPP_CREATE: 'rpp:create',
  KISI_CREATE: 'kisi:create',
  SLIDE_CREATE: 'slide:create',
  TTS_CREATE: 'tts:create',

  // Bank Materi & Soal
  MATERI_READ: 'materi:read',
  MATERI_UPLOAD: 'materi:upload',
  SOAL_SHARE: 'soal:share',

  // Presensi & Kegiatan
  ABSENSI_CHECKIN: 'absensi:checkin',
  ABSENSI_MANAGE: 'absensi:manage',
  KEGIATAN_MANAGE: 'kegiatan:manage',

  // Sertifikat & Pengesahan Digital (Dual Sign-Off)
  SERTIFIKAT_SIGN_KETUA: 'sertifikat:sign_ketua',
  SERTIFIKAT_SIGN_PENGAWAS: 'sertifikat:sign_pengawas',
  SERTIFIKAT_REVOKE: 'sertifikat:revoke',
  SERTIFIKAT_VIEW_ALL: 'sertifikat:view_all',

  // Administrasi Gugus & Sekolah
  SCHOOL_MANAGE: 'school:manage',
  TEACHER_MANAGE: 'teacher:manage',
  SURAT_MANAGE: 'surat:manage',
  AUDIT_VIEW: 'audit:view',
  SETTINGS_MANAGE: 'settings:manage',
  TENANT_MANAGE: 'tenant:manage'
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

const ADMIN_PERMISSIONS: Permission[] = Object.values(PERMISSIONS).filter(
  (p) => p !== PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS
);

const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  // Separation of Duties (SoD): SERTIFIKAT_SIGN_PENGAWAS is exclusively held by the 'pengawas' role
  super_admin: ADMIN_PERMISSIONS,
  admin: ADMIN_PERMISSIONS,
  operator: [
    PERMISSIONS.RPP_CREATE,
    PERMISSIONS.KISI_CREATE,
    PERMISSIONS.SLIDE_CREATE,
    PERMISSIONS.TTS_CREATE,
    PERMISSIONS.MATERI_READ,
    PERMISSIONS.MATERI_UPLOAD,
    PERMISSIONS.SOAL_SHARE,
    PERMISSIONS.ABSENSI_CHECKIN,
    PERMISSIONS.ABSENSI_MANAGE,
    PERMISSIONS.KEGIATAN_MANAGE,
    PERMISSIONS.SERTIFIKAT_VIEW_ALL,
    PERMISSIONS.SCHOOL_MANAGE,
    PERMISSIONS.TEACHER_MANAGE,
    PERMISSIONS.SURAT_MANAGE
  ],
  ketua_kkg: [
    PERMISSIONS.RPP_CREATE,
    PERMISSIONS.KISI_CREATE,
    PERMISSIONS.SLIDE_CREATE,
    PERMISSIONS.TTS_CREATE,
    PERMISSIONS.MATERI_READ,
    PERMISSIONS.MATERI_UPLOAD,
    PERMISSIONS.SOAL_SHARE,
    PERMISSIONS.ABSENSI_CHECKIN,
    PERMISSIONS.ABSENSI_MANAGE,
    PERMISSIONS.KEGIATAN_MANAGE,
    PERMISSIONS.SERTIFIKAT_SIGN_KETUA,
    PERMISSIONS.SERTIFIKAT_VIEW_ALL,
    PERMISSIONS.SURAT_MANAGE,
    PERMISSIONS.AUDIT_VIEW
  ],
  pengawas: [
    PERMISSIONS.RPP_CREATE,
    PERMISSIONS.KISI_CREATE,
    PERMISSIONS.SLIDE_CREATE,
    PERMISSIONS.TTS_CREATE,
    PERMISSIONS.MATERI_READ,
    PERMISSIONS.SOAL_SHARE,
    PERMISSIONS.ABSENSI_CHECKIN,
    PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS,
    PERMISSIONS.SERTIFIKAT_REVOKE,
    PERMISSIONS.SERTIFIKAT_VIEW_ALL,
    PERMISSIONS.AUDIT_VIEW
  ],
  kepala_sekolah: [
    PERMISSIONS.RPP_CREATE,
    PERMISSIONS.KISI_CREATE,
    PERMISSIONS.SLIDE_CREATE,
    PERMISSIONS.TTS_CREATE,
    PERMISSIONS.MATERI_READ,
    PERMISSIONS.MATERI_UPLOAD,
    PERMISSIONS.SOAL_SHARE,
    PERMISSIONS.ABSENSI_CHECKIN,
    PERMISSIONS.SCHOOL_MANAGE
  ],
  user: [
    PERMISSIONS.RPP_CREATE,
    PERMISSIONS.KISI_CREATE,
    PERMISSIONS.SLIDE_CREATE,
    PERMISSIONS.TTS_CREATE,
    PERMISSIONS.MATERI_READ,
    PERMISSIONS.MATERI_UPLOAD,
    PERMISSIONS.SOAL_SHARE,
    PERMISSIONS.ABSENSI_CHECKIN
  ]
};

export function getEffectiveRole(user: { role?: string | null; role_label?: string | null; role_extended?: string | null } | null | undefined): string {
  return String(user?.role_extended || user?.role_label || user?.role || 'user').trim().toLowerCase();
}

/**
 * Check if a given role has a specific permission
 */
export function hasPermission(role: string | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  const normalizedRole = role.toLowerCase();
  const permissions = ROLE_PERMISSIONS[normalizedRole] || ROLE_PERMISSIONS.user;
  return permissions.includes(permission);
}

/**
 * Get full list of permissions for a role
 */
export function getRolePermissions(role: string | undefined | null): Permission[] {
  if (!role) return [...ROLE_PERMISSIONS.user];
  const normalizedRole = role.toLowerCase();
  return [...(ROLE_PERMISSIONS[normalizedRole] || ROLE_PERMISSIONS.user)];
}
