-- =============================================
-- Migration 0050: Paket B Document Output Fields
-- 1. Persist waktu, tempat, narasumber, tema metadata on laporan_kegiatan
-- 2. Persist lampiran metadata on surat_undangan
-- =============================================

ALTER TABLE laporan_kegiatan ADD COLUMN waktu TEXT;
ALTER TABLE laporan_kegiatan ADD COLUMN tempat TEXT;
ALTER TABLE laporan_kegiatan ADD COLUMN narasumber TEXT;
ALTER TABLE laporan_kegiatan ADD COLUMN tema TEXT;

ALTER TABLE surat_undangan ADD COLUMN lampiran TEXT;
