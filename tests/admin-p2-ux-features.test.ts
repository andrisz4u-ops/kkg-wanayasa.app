// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { formatAuditAction, getAuditLogs, getAuditStats } from '../src/lib/audit';
import { migratedDatabase } from './helpers/migrated-db';

const dbs: ReturnType<typeof migratedDatabase>[] = [];
afterEach(() => {
  dbs.splice(0).forEach((db) => db.close());
});

describe('P2 Audit Forensic Backend Helpers', () => {
  it('formats all admin, sekolah, AI provider, template, and cleanup audit actions cleanly', () => {
    expect(formatAuditAction('USER_CREATE')).toBe('Tambah User');
    expect(formatAuditAction('USER_APPROVE')).toBe('Setujui User');
    expect(formatAuditAction('USER_REJECT')).toBe('Tolak Pendaftar');
    expect(formatAuditAction('USER_BULK_REJECT')).toBe('Tolak Massal');
    expect(formatAuditAction('SEKOLAH_KOP_UPLOAD')).toBe('Upload Kop Surat');
    expect(formatAuditAction('AI_PROVIDER_CREATE')).toBe('Tambah Provider AI');
    expect(formatAuditAction('AI_PROVIDER_TOGGLE')).toBe('Toggle Provider AI');
    expect(formatAuditAction('LOGS_CLEANUP')).toBe('Pembersihan Log Audit');
  });

  it('orders same-second audit logs deterministically by id DESC and counts WIB today stats', async () => {
    const db = migratedDatabase();
    dbs.push(db);
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, is_approved)
      VALUES (600, 'Admin Audit', 'audit600@test.local', 'h', 'admin', 'admin', 1);
      INSERT INTO audit_logs(id, user_id, action, entity_type, details, created_at) VALUES
        (10, 600, 'USER_CREATE', 'user', '{"n":1}', datetime('now')),
        (11, 600, 'USER_APPROVE', 'user', '{"n":2}', datetime('now'));
    `);

    const { logs, total } = await getAuditLogs(db as any, { offset: 0, limit: 10 });
    expect(total).toBeGreaterThanOrEqual(2);
    expect(logs[0].id).toBe(11);
    expect(logs[1].id).toBe(10);

    const stats = await getAuditStats(db as any);
    expect(stats.total).toBeGreaterThanOrEqual(2);
    expect(stats.today).toBeGreaterThanOrEqual(2);
  });
});

describe('P2 Admin Panel UX, A11y & Operational Contracts', () => {
  it('unifies admin modals with ui-dialog, adds aria-live to showToast, and wires CSS compact density', () => {
    const sharedSrc = readFileSync('public/static/js/pages/admin-modules/shared-state.js', 'utf8');
    expect(sharedSrc).toContain("import { openUiDialog, closeUiDialog } from '../../ui-dialog.js'");
    expect(sharedSrc).toContain('openUiDialog(modal');
    expect(sharedSrc).toContain('closeUiDialog(modal)');

    const utilsSrc = readFileSync('public/static/js/utils.js', 'utf8');
    expect(utilsSrc).toContain("toast.setAttribute('aria-live'");
    expect(utilsSrc).toContain('aria-label="Tutup notifikasi"');

    const cssSrc = readFileSync('src/styles/workspace-refinement.css', 'utf8');
    expect(cssSrc).toContain('[data-admin-density="compact"]');
    expect(cssSrc).toContain('.control-mode-label');
  });

  it('provides Forensic Audit Console, Live Kop Preview, AI Health/Priority, Reset Password Generator, Sekolah Filter, and Isolated Print', () => {
    const logsSrc = readFileSync('public/static/js/pages/admin-modules/logs.js', 'utf8');
    expect(logsSrc).toContain('window.inspectAuditLog');
    expect(logsSrc).toContain('window.exportAuditLogsCsv');
    expect(logsSrc).toContain('window.cleanupAuditLogs');
    expect(logsSrc).toContain('window.loadAuditLogsEntities');

    const settingsSrc = readFileSync('public/static/js/pages/admin-modules/settings.js', 'utf8');
    expect(settingsSrc).toContain('renderLiveKopSuratPreview');
    expect(settingsSrc).toContain('window.removeLogo');
    expect(settingsSrc).toContain("'image/webp'");

    const aiSrc = readFileSync('public/static/js/pages/admin-modules/ai-providers.js', 'utf8');
    expect(aiSrc).toContain('ai-health-summary-banner');
    expect(aiSrc).toContain('window.moveAiProviderPriority');
    expect(aiSrc).toContain('p.last_error');

    const uiSrc = readFileSync('public/static/js/pages/admin-modules/ui.js', 'utf8');
    expect(uiSrc).toContain('window.generateTempPassword');
    expect(uiSrc).toContain('window.copyResetPassword');
    expect(uiSrc).toContain('window.toggleResetPasswordVisibility');

    const usersSrc = readFileSync('public/static/js/pages/admin-modules/users.js', 'utf8');
    expect(usersSrc).toContain('window.exportSelectedUsersCsv');
    expect(usersSrc).toContain('window.filterPendingApprovals');

    const sekolahSrc = readFileSync('public/static/js/pages/admin-modules/sekolah.js', 'utf8');
    expect(sekolahSrc).toContain('window.filterSekolahTable');
    expect(sekolahSrc).toContain('window.exportSelectedSekolahCsv');
    expect(sekolahSrc).toContain('Kop Surat OK');

    const dashSrc = readFileSync('public/static/js/pages/admin-modules/dashboard.js', 'utf8');
    expect(dashSrc).toContain("document.createElement('iframe')");
    expect(dashSrc).toContain('official-report-canvas');
  });

  it('keeps admin.js DOM balanced with zero dead placeholder toolbars and all new P2 controls present', () => {
    const adminSrc = readFileSync('public/static/js/pages/admin.js', 'utf8');
    const m = adminSrc.match(/const innerContent = `([\s\S]*?)`;\s*\n\s*return renderAdminLayout/);
    expect(m).not.toBeNull();
    const html = m![1];

    const opens = (html.match(/<div\b/gi) || []).length;
    const closes = (html.match(/<\/div\s*>/gi) || []).length;
    expect(opens).toBe(closes);

    expect(html).not.toContain('Siap untuk bulk action tahap berikutnya');
    expect(html).toContain('id="audit-log-detail-modal"');
    expect(html).toContain('id="kop-surat-live-preview"');
    expect(html).toContain('id="sekolah-search-input"');
    expect(html).toContain('id="user-status-filter"');
    expect(html).toContain('id="pending-search-input"');
    expect(html).toContain('id="reset-password-target"');
  });
});
