-- =============================================
-- Migration 0048: Enterprise Wave 2 — R2 Storage Offload, AI FinOps Quotas & D1 Backups
-- 1. Content-addressed R2 storage pointer on assessment_image_assets (offloads BLOBs from D1)
-- 2. Per-school / cluster AI usage quotas & budget caps (FinOps governance)
-- 3. Persistent D1-to-R2 backup run ledger for DR auditability
-- =============================================

ALTER TABLE assessment_image_assets ADD COLUMN storage_key TEXT;
CREATE INDEX IF NOT EXISTS idx_assessment_image_assets_storage_key ON assessment_image_assets(storage_key);

-- Deferred R2 GC queue to eliminate TOCTOU race between concurrent upload/migration and deletion
CREATE TABLE IF NOT EXISTS r2_gc_queue (
    storage_key TEXT PRIMARY KEY,
    enqueued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_r2_gc_queue_enqueued_at ON r2_gc_queue(enqueued_at);

CREATE TABLE IF NOT EXISTS ai_school_quotas (
    school_key TEXT PRIMARY KEY,
    school_label TEXT NOT NULL,
    daily_request_limit INTEGER NOT NULL DEFAULT 150,
    monthly_request_limit INTEGER NOT NULL DEFAULT 3000,
    monthly_token_limit INTEGER NOT NULL DEFAULT 6000000,
    monthly_budget_usd REAL NOT NULL DEFAULT 15.0,
    is_enabled INTEGER NOT NULL DEFAULT 0,
    updated_by INTEGER,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
);

INSERT OR IGNORE INTO ai_school_quotas (
    school_key, school_label, daily_request_limit, monthly_request_limit,
    monthly_token_limit, monthly_budget_usd, is_enabled
) VALUES (
    '*', 'Default Semua Sekolah (Gugus)', 150, 3000, 6000000, 15.0, 0
);

CREATE TABLE IF NOT EXISTS backup_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    backup_type TEXT NOT NULL CHECK (backup_type IN ('scheduled_sql', 'manual_snapshot', 'pre_migration')),
    r2_key TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    tables_count INTEGER NOT NULL DEFAULT 0,
    row_count INTEGER NOT NULL DEFAULT 0,
    checksum_sha256 TEXT,
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'failed')),
    notes TEXT,
    triggered_by INTEGER,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_backup_runs_created_at ON backup_runs(created_at DESC);
