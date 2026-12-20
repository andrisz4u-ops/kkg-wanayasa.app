-- =============================================
-- Migration 0047: Enterprise Security & AI Telemetry Hardening
-- 1. Persistent PIN attempt lockout for certificate magic approval tokens (prevents distributed brute-force)
-- 2. AI token & provider telemetry columns on ai_generation_logs (FinOps foundation)
-- =============================================

ALTER TABLE certificate_approval_tokens ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE certificate_approval_tokens ADD COLUMN locked_until DATETIME;

ALTER TABLE ai_generation_logs ADD COLUMN prompt_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_generation_logs ADD COLUMN completion_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_generation_logs ADD COLUMN total_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ai_generation_logs ADD COLUMN model_name TEXT;
ALTER TABLE ai_generation_logs ADD COLUMN failover_from TEXT;
