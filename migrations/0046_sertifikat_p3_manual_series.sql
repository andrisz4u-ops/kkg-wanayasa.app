-- =============================================
-- Migration 0046: Sertifikat Paket P3
-- 1. Program Seri Multi-Pertemuan (mis. 1 Semester = 32 JP, minimal hadir 75%)
-- 2. Sertifikat Manual / Bulk / Seri (mendukung Narasumber, Fasilitator, Panitia, Tamu eksternal)
-- =============================================

CREATE TABLE IF NOT EXISTS program_sertifikat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama_program TEXT NOT NULL,
  jenis_kegiatan TEXT DEFAULT 'Program Pengembangan Keprofesian Berkelanjutan (PKB)',
  tahun_ajaran TEXT DEFAULT '',
  tanggal_mulai TEXT NOT NULL,
  tanggal_selesai TEXT NOT NULL,
  tempat TEXT DEFAULT '',
  min_attendance_pct INTEGER NOT NULL DEFAULT 75,
  cert_theme TEXT DEFAULT 'classic_navy',
  nomor_surat_prefix TEXT DEFAULT '421.2',
  narasumber TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'issued')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS program_kegiatan_map (
  program_id INTEGER NOT NULL REFERENCES program_sertifikat(id) ON DELETE CASCADE,
  kegiatan_id INTEGER NOT NULL REFERENCES kegiatan(id) ON DELETE CASCADE,
  urutan INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (program_id, kegiatan_id)
);

CREATE TABLE IF NOT EXISTS sertifikat_manual (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_type TEXT NOT NULL DEFAULT 'manual' CHECK(source_type IN ('manual', 'bulk', 'series')),
  kegiatan_id INTEGER REFERENCES kegiatan(id) ON DELETE SET NULL,
  program_id INTEGER REFERENCES program_sertifikat(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  nomor_sertifikat TEXT NOT NULL UNIQUE,
  token_hash TEXT NOT NULL UNIQUE,
  recipient_name TEXT NOT NULL,
  recipient_nip TEXT DEFAULT '',
  recipient_school TEXT DEFAULT '',
  recipient_mapel TEXT DEFAULT '',
  recipient_role TEXT NOT NULL DEFAULT 'PESERTA AKTIF',
  judul_kegiatan TEXT NOT NULL,
  jenis_kegiatan TEXT NOT NULL DEFAULT 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)',
  tanggal_mulai TEXT NOT NULL,
  tanggal_selesai TEXT,
  tempat TEXT DEFAULT '',
  alokasi_jp INTEGER NOT NULL DEFAULT 4,
  narasumber TEXT DEFAULT '',
  materi_struktur TEXT,
  cert_theme TEXT DEFAULT 'classic_navy',
  ttd_ketua_nama TEXT,
  ttd_ketua_nip TEXT,
  ttd_ketua_at DATETIME,
  ttd_pengawas_nama TEXT,
  ttd_pengawas_nip TEXT,
  ttd_pengawas_at DATETIME,
  status TEXT NOT NULL DEFAULT 'terbit' CHECK(status IN ('terbit', 'revoked')),
  issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  issued_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  snapshot_json TEXT,
  payload_sha256 TEXT,
  digital_sig TEXT,
  revoked_at DATETIME,
  revoked_by INTEGER,
  revoked_reason TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sertifikat_manual_user ON sertifikat_manual(user_id, status);
CREATE INDEX IF NOT EXISTS idx_sertifikat_manual_program ON sertifikat_manual(program_id, user_id);
CREATE INDEX IF NOT EXISTS idx_sertifikat_manual_kegiatan ON sertifikat_manual(kegiatan_id);
CREATE INDEX IF NOT EXISTS idx_program_sertifikat_created ON program_sertifikat(created_at DESC);
