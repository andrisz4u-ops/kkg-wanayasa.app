-- =============================================
-- Migration 0049: Paket A P0 Security & Tenant Isolation
-- 1. Multi-tenant isolation column on materi
-- 2. Ownership tracking (created_by) on curriculum_standard_chapters (book profiles)
-- =============================================

ALTER TABLE materi ADD COLUMN tenant_id TEXT DEFAULT 'kkg-gugus-3-wanayasa';
CREATE INDEX IF NOT EXISTS idx_materi_tenant ON materi(tenant_id);

ALTER TABLE curriculum_standard_chapters ADD COLUMN created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_curr_chapters_creator ON curriculum_standard_chapters(created_by);
