-- =============================================
-- Migration 0045: Sertifikat Paket P1 & P2
-- 1. Extended roles (ketua_kkg, pengawas, super_admin, kepala_sekolah) without destructive users rebuild
-- 2. Signer profiles (TTD PNG, Stempel PNG, PIN hash) & Magic Approval Tokens
-- 3. Year-scoped certificate number counters
-- 4. Kegiatan workflow metadata (jenis_kegiatan, approval_status, cert_theme, signed_by)
-- 5. Immutable certificate snapshot, SHA-256/HMAC signature, & revocation lifecycle
-- 6. Composite performance indexes
-- =============================================

-- 1. Extended effective role column (preserves 0001 & 0011 CHECK constraints safely)
ALTER TABLE users ADD COLUMN role_extended TEXT CHECK(role_extended IN ('super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas', 'kepala_sekolah', 'user'));
UPDATE users SET role_extended = COALESCE(role_label, role, 'user') WHERE role_extended IS NULL;
CREATE INDEX IF NOT EXISTS idx_users_role_extended ON users(role_extended);

-- 2. Signer profiles for Ketua KKG & Pengawas Pembina (private R2 assets + 6-digit PIN hash)
CREATE TABLE IF NOT EXISTS signer_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role_type TEXT NOT NULL UNIQUE CHECK(role_type IN ('ketua_kkg', 'pengawas')),
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  nama_gelar TEXT NOT NULL DEFAULT '',
  nip TEXT DEFAULT '',
  jabatan TEXT DEFAULT '',
  instansi TEXT DEFAULT '',
  signature_r2_key TEXT DEFAULT '',
  stamp_r2_key TEXT DEFAULT '',
  pin_hash TEXT DEFAULT '',
  updated_by INTEGER,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. One-time Magic Approval Link tokens (e.g., WhatsApp approval for Pengawas / Ketua)
CREATE TABLE IF NOT EXISTS certificate_approval_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kegiatan_id INTEGER NOT NULL REFERENCES kegiatan(id) ON DELETE CASCADE,
  role_type TEXT NOT NULL CHECK(role_type IN ('ketua_kkg', 'pengawas')),
  token_hash TEXT NOT NULL UNIQUE,
  created_by INTEGER,
  expires_at DATETIME NOT NULL,
  used_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_approval_tokens_kegiatan ON certificate_approval_tokens(kegiatan_id, role_type);

-- 4. Year-scoped certificate numbering counters (per org scope & calendar year)
CREATE TABLE IF NOT EXISTS certificate_number_counters (
  scope_key TEXT NOT NULL,
  year INTEGER NOT NULL,
  last_value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (scope_key, year)
);

-- 5. Kegiatan workflow, visual theme & signer user references
ALTER TABLE kegiatan ADD COLUMN jenis_kegiatan TEXT DEFAULT 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)';
ALTER TABLE kegiatan ADD COLUMN approval_status TEXT DEFAULT 'draft';
ALTER TABLE kegiatan ADD COLUMN rejection_note TEXT;
ALTER TABLE kegiatan ADD COLUMN ttd_ketua_by INTEGER;
ALTER TABLE kegiatan ADD COLUMN ttd_pengawas_by INTEGER;
ALTER TABLE kegiatan ADD COLUMN cert_theme TEXT DEFAULT 'classic_navy';

-- Backfill approval_status for existing activities
UPDATE kegiatan
SET approval_status = CASE
  WHEN ttd_ketua_at IS NOT NULL AND ttd_pengawas_at IS NOT NULL THEN 'disetujui'
  WHEN ttd_ketua_at IS NOT NULL THEN 'menunggu_ttd_pengawas'
  ELSE 'draft'
END
WHERE approval_status IS NULL OR approval_status = 'draft';

-- 6. Immutable certificate snapshot, cryptographic signature & revocation lifecycle
ALTER TABLE sertifikat_presensi ADD COLUMN issued_at DATETIME;
ALTER TABLE sertifikat_presensi ADD COLUMN snapshot_json TEXT;
ALTER TABLE sertifikat_presensi ADD COLUMN payload_sha256 TEXT;
ALTER TABLE sertifikat_presensi ADD COLUMN digital_sig TEXT;
ALTER TABLE sertifikat_presensi ADD COLUMN revoked_at DATETIME;
ALTER TABLE sertifikat_presensi ADD COLUMN revoked_by INTEGER;
ALTER TABLE sertifikat_presensi ADD COLUMN revoked_reason TEXT;
ALTER TABLE sertifikat_presensi ADD COLUMN recipient_role TEXT DEFAULT 'PESERTA AKTIF';

-- 7. Composite performance indexes
CREATE INDEX IF NOT EXISTS idx_sertifikat_user_status ON sertifikat_presensi(user_id, status);
CREATE INDEX IF NOT EXISTS idx_sertifikat_kegiatan_status ON sertifikat_presensi(kegiatan_id, status);
CREATE INDEX IF NOT EXISTS idx_absensi_kegiatan_status ON absensi(kegiatan_id, status);
CREATE INDEX IF NOT EXISTS idx_kegiatan_tanggal ON kegiatan(tanggal DESC);
