// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import app from '../src/index';
import admin from '../src/routes/admin';
import sekolah from '../src/routes/sekolah';
import templates from '../src/routes/templates';
import dashboard from '../src/routes/dashboard';
import { resetRateLimits } from '../src/lib/ratelimit';
import { validateOutboundAiUrl, isSafeLogoOrKopUrl } from '../src/lib/url-safety';
import { encrypt, isEncrypted } from '../src/lib/crypto';
import { migratedDatabase } from './helpers/migrated-db';
import { escapeHtml, sanitizeCsvCell, sanitizeSafeUrl } from '../public/static/js/utils.js';

const ENC_KEY = 'fixture-encryption-key-for-p0-security-tests';

let db: ReturnType<typeof migratedDatabase>;
const mounted = new Hono()
  .route('/api/admin', admin)
  .route('/api/sekolah', sekolah)
  .route('/api/templates', templates)
  .route('/api/dashboard', dashboard);

function req(
  path: string,
  {
    method = 'GET',
    cookie = 'session=admin-sess',
    body,
    extraEnv = {},
  }: { method?: string; cookie?: string; body?: any; extraEnv?: Record<string, any> } = {}
) {
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  const init: RequestInit = { method, headers };
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  return mounted.request(path, init, {
    DB: db as any,
    ENCRYPTION_KEY: ENC_KEY,
    ENVIRONMENT: 'production',
    ...extraEnv,
  });
}

beforeEach(() => {
  resetRateLimits();
  db = migratedDatabase();
  // Create users across all roles: super_admin (800), admin (801), operator (802), active user (803), pending user (804)
  // Note: migrations/0011 has CHECK(role_label IN ('admin','operator','user')) in SQLite; seed super_admin via role_label update or direct schema check
  db.sqlite.exec(`
    INSERT INTO users(id, nama, email, password_hash, role, role_label, is_approved, is_active) VALUES
      (801, 'Admin Biasa', 'admin801@test.local', 'hash', 'admin', 'admin', 1, 1),
      (802, 'Operator Gugus', 'op802@test.local', 'hash', 'admin', 'operator', 1, 1),
      (803, 'Guru Aktif', 'guru803@test.local', 'hash', 'user', 'user', 1, 1),
      (804, 'Guru Pending', 'pending804@test.local', 'hash', 'user', 'user', 0, 1);
    INSERT INTO sessions(id, user_id, expires_at) VALUES
      ('admin-sess', 801, datetime('now', '+1 day')),
      ('operator-sess', 802, datetime('now', '+1 day')),
      ('user-sess', 803, datetime('now', '+1 day'));
  `);
  // Insert a super_admin row (bypassing legacy 0011 check constraint if present by checking table SQL)
  db.sqlite.exec(`
    PRAGMA ignore_check_constraints = ON;
    INSERT INTO users(id, nama, email, password_hash, role, role_label, is_approved, is_active) VALUES
      (800, 'Super Admin', 'super800@test.local', 'hash', 'admin', 'super_admin', 1, 1);
    PRAGMA ignore_check_constraints = OFF;
  `);
  db.sqlite.exec(`INSERT INTO sessions(id, user_id, expires_at) VALUES ('super-sess', 800, datetime('now', '+1 day'));`);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe('P0 XSS, CSV & URL Sanitization Helpers', () => {
  it('escapes quotes and HTML special characters in escapeHtml()', () => {
    const payload = `Ma'ruf "Admin" <script>alert('xss')</script> &`;
    const escaped = escapeHtml(payload);
    expect(escaped).toBe('Ma&#39;ruf &quot;Admin&quot; &lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt; &amp;');
    expect(escaped).not.toContain('"');
    expect(escaped).not.toContain("'");
    expect(escaped).not.toContain('<');
  });

  it('neutralizes CSV/DDE formula injection prefixes in sanitizeCsvCell()', () => {
    expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe(`"'=CMD|' /C calc'!A0"`);
    expect(sanitizeCsvCell('+2+3')).toBe(`"'+2+3"`);
    expect(sanitizeCsvCell('-10')).toBe(`"'-10"`);
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe(`"'@SUM(A1:A2)"`);
    expect(sanitizeCsvCell('SDN "1" Wanayasa')).toBe(`"SDN ""1"" Wanayasa"`);
  });

  it('blocks dangerous URL schemes in sanitizeSafeUrl() and isSafeLogoOrKopUrl()', () => {
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeSafeUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(sanitizeSafeUrl('//evil.example/x.png')).toBe('');
    expect(sanitizeSafeUrl('/api/files/logos/abc.png')).toBe('/api/files/logos/abc.png');
    expect(sanitizeSafeUrl('https://cdn.example.com/logo.png')).toBe('https://cdn.example.com/logo.png');

    expect(isSafeLogoOrKopUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeLogoOrKopUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafeLogoOrKopUrl('/api/files/logos/kkg.png')).toBe(true);
  });
});

describe('P0 RBAC & Privilege Escalation Matrix', () => {
  it('blocks operator from using /users/:id/reject on active users, admins, super_admin, or self, while allowing pending user rejection', async () => {
    // Active approved user cannot be deleted via reject
    const rActive = await req('/api/admin/users/803/reject', { method: 'POST', cookie: 'session=operator-sess', body: { reason: 'test' } });
    expect(rActive.status).toBe(400);
    expect(db.sqlite.prepare('SELECT id FROM users WHERE id=803').get()).toBeDefined();

    // Super admin & admin & self cannot be rejected
    expect((await req('/api/admin/users/800/reject', { method: 'POST', cookie: 'session=operator-sess', body: {} })).status).toBe(403);
    expect((await req('/api/admin/users/801/reject', { method: 'POST', cookie: 'session=operator-sess', body: {} })).status).toBe(403);
    expect((await req('/api/admin/users/802/reject', { method: 'POST', cookie: 'session=operator-sess', body: {} })).status).toBe(403);

    // Pending user (is_approved = 0) CAN be rejected even with empty body
    const rPending = await req('/api/admin/users/804/reject', { method: 'POST', cookie: 'session=operator-sess' });
    expect(rPending.status).toBe(200);
    expect(db.sqlite.prepare('SELECT id FROM users WHERE id=804').get()).toBeUndefined();
    expect(db.sqlite.prepare("SELECT action FROM audit_logs WHERE action='USER_REJECT' AND entity_id=804").get()).toBeDefined();
  });

  it('prevents regular admin from creating, promoting, resetting, or deleting super_admin', async () => {
    const createSuper = await req('/api/admin/users', {
      method: 'POST',
      cookie: 'session=admin-sess',
      body: { nama: 'Rogue Super', email: 'rogue@test.local', password: 'Password123', role: 'super_admin' },
    });
    expect(createSuper.status).toBe(403);

    const promoteSuper = await req('/api/admin/users/803', {
      method: 'PUT',
      cookie: 'session=admin-sess',
      body: { role: 'super_admin' },
    });
    expect(promoteSuper.status).toBe(403);

    const editSuper = await req('/api/admin/users/800', {
      method: 'PUT',
      cookie: 'session=admin-sess',
      body: { nama: 'Hijacked' },
    });
    expect(editSuper.status).toBe(403);

    const resetSuper = await req('/api/admin/users/800/reset-password', {
      method: 'POST',
      cookie: 'session=admin-sess',
      body: { new_password: 'Password123' },
    });
    expect(resetSuper.status).toBe(403);

    const deleteSuper = await req('/api/admin/users/800', {
      method: 'DELETE',
      cookie: 'session=admin-sess',
    });
    expect(deleteSuper.status).toBe(403);
  });

  it('restricts AI providers list/presets, CP writes/reset, and /api/ai-diagnostic from operator', async () => {
    expect((await req('/api/admin/ai-providers', { cookie: 'session=operator-sess' })).status).toBe(403);
    expect((await req('/api/admin/ai-providers/presets', { cookie: 'session=operator-sess' })).status).toBe(403);
    expect((await req('/api/admin/ai-providers', { cookie: 'session=admin-sess' })).status).toBe(200);

    expect((await req('/api/admin/cp', { method: 'POST', cookie: 'session=operator-sess', body: { mata_pelajaran: 'X', fase: 'Fase A', teks_cp: 'Teks' } })).status).toBe(403);
    expect((await req('/api/admin/cp/reset', { method: 'POST', cookie: 'session=operator-sess', body: { reset_all: true } })).status).toBe(403);

    const diagOp = await app.request('/api/ai-diagnostic', { headers: { Cookie: 'session=operator-sess' } }, { DB: db as any, ENVIRONMENT: 'production' } as any);
    expect(diagOp.status).toBe(403);

    const diagAdmin = await app.request('/api/ai-diagnostic', { headers: { Cookie: 'session=admin-sess' } }, {
      DB: db as any,
      ENVIRONMENT: 'production',
      MISTRAL_API_KEY: 'sk-supersecret-mistral-token-9999',
    } as any);
    expect(diagAdmin.status).toBe(200);
    const diagText = await diagAdmin.text();
    expect(diagText).not.toContain('sk-super');
    expect(diagText).not.toContain('stack');
  });

  it('allows super_admin on sekolah, templates, and dashboard trends while enforcing strict DELETE & template auth', async () => {
    // Sekolah: operator cannot delete, super_admin can create & delete
    const createdSch = await req('/api/sekolah', {
      method: 'POST',
      cookie: 'session=super-sess',
      body: { nama: 'SDN Uji Super', tipe: 'negeri' },
    });
    expect(createdSch.status).toBe(201);
    const schId = ((await createdSch.json()) as any).data.id;

    // Invalid kop_surat_url rejected
    expect((await req(`/api/sekolah/${schId}`, {
      method: 'PUT',
      cookie: 'session=super-sess',
      body: { nama: 'SDN Uji Super', kop_surat_url: 'javascript:alert(1)' },
    })).status).toBe(400);

    expect((await req(`/api/sekolah/${schId}`, { method: 'DELETE', cookie: 'session=operator-sess' })).status).toBe(403);
    expect((await req(`/api/sekolah/${schId}`, { method: 'DELETE', cookie: 'session=super-sess' })).status).toBe(200);

    // Templates: anonymous cannot list inactive or preview
    expect((await req('/api/templates?active=false', { cookie: '' })).status).toBe(401);
    expect((await req('/api/templates/1/preview', { method: 'POST', cookie: '', body: { data: {} } })).status).toBe(401);

    // Super admin can create, update (clearing variables when placeholders removed), toggle, and delete
    const tplCreate = await req('/api/templates', {
      method: 'POST',
      cookie: 'session=super-sess',
      body: { nama: 'Surat Uji', jenis: 'edaran', konten: 'Halo {{nama_guru}}' },
    });
    expect(tplCreate.status).toBe(201);
    const tplId = ((await tplCreate.json()) as any).data.id;

    expect((await req(`/api/templates/${tplId}`, {
      method: 'PUT',
      cookie: 'session=super-sess',
      body: { konten: 'Konten polos tanpa placeholder' },
    })).status).toBe(200);
    const tplRow: any = db.sqlite.prepare('SELECT variables FROM surat_templates WHERE id=?').get(tplId);
    expect(JSON.parse(tplRow.variables)).toEqual([]);

    expect((await req(`/api/templates/${tplId}/toggle`, { method: 'POST', cookie: 'session=super-sess' })).status).toBe(200);
    expect((await req(`/api/templates/${tplId}`, { method: 'DELETE', cookie: 'session=super-sess' })).status).toBe(200);

    // Dashboard trends allows super_admin
    const trendsRes = await req('/api/dashboard/trends', { cookie: 'session=super-sess' });
    expect(trendsRes.status).toBe(200);
  });
});

describe('P0 SSRF, Logo Magic-Bytes, and Settings Secret Encryption', () => {
  it('blocks private, loopback, metadata, and plain-http URLs in production', () => {
    expect(validateOutboundAiUrl('http://169.254.169.254/latest/meta-data', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('https://169.254.169.254/v1', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('http://127.0.0.1:11434/v1', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('https://10.0.0.5/v1', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('https://192.168.1.10/v1', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('https://metadata.google.internal/v1', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('http://api.openai.com/v1', { ENVIRONMENT: 'production' }).ok).toBe(false);
    expect(validateOutboundAiUrl('https://api.openai.com/v1', { ENVIRONMENT: 'production' }).ok).toBe(true);
    expect(validateOutboundAiUrl('http://localhost:11434/v1', { ENVIRONMENT: 'development' }).ok).toBe(true);
  });

  it('blocks key exfiltration when /fetch-models is given a mismatched base_url with provider_id + masked key', async () => {
    const encryptedKey = await encrypt('sk-real-production-secret-key-9999', { ENCRYPTION_KEY: ENC_KEY });
    db.sqlite.prepare(`
      INSERT INTO ai_providers(id, name, slug, api_type, base_url, model, api_key, is_active)
      VALUES (950, 'OpenAI Prod', 'openai-prod', 'openai_compat', 'https://api.openai.com/v1', 'gpt-4o', ?, 1)
    `).run(encryptedKey);

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await req('/api/admin/ai-providers/fetch-models', {
      method: 'POST',
      cookie: 'session=admin-sess',
      body: {
        provider_id: 950,
        base_url: 'https://attacker.example/steal',
        api_key: 'sk-r****9999',
        api_type: 'openai_compat',
      },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'BASE_URL_MISMATCH' } });
    expect(fetchMock).not.toHaveBeenCalled();

    // Direct SSRF to cloud metadata also blocked without fetch
    const ssrfRes = await req('/api/admin/ai-providers/fetch-models', {
      method: 'POST',
      cookie: 'session=admin-sess',
      body: {
        base_url: 'http://169.254.169.254/latest/meta-data',
        api_key: 'manual-key',
      },
    });
    expect(ssrfRes.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects spoofed HTML bytes uploaded as image/png on /settings/logo', async () => {
    const fd = new FormData();
    const fakePng = new File(['<html><script>alert(1)</script></html>'], 'evil.png', { type: 'image/png' });
    fd.append('logo', fakePng);

    const res = await req('/api/admin/settings/logo', {
      method: 'POST',
      cookie: 'session=admin-sess',
      body: fd,
    });
    expect(res.status).toBe(400);
  });

  it('encrypts legacy API keys stored via PUT /admin/settings and masks them on GET /admin/settings', async () => {
    const putRes = await req('/api/admin/settings', {
      method: 'PUT',
      cookie: 'session=admin-sess',
      body: { vultr_api_key: 'vultr-secret-test-key-9876' },
    });
    expect(putRes.status).toBe(200);

    const rawRow: any = db.sqlite.prepare("SELECT value FROM settings WHERE key='vultr_api_key'").get();
    expect(rawRow?.value).toBeTruthy();
    expect(isEncrypted(rawRow.value)).toBe(true);
    expect(rawRow.value).not.toContain('vultr-secret');

    const getRes = await req('/api/admin/settings', { cookie: 'session=admin-sess' });
    expect(getRes.status).toBe(200);
    const data: any = await getRes.json();
    expect(data.data.vultr_api_key).toBe('vult****9876');
  });
});

describe('P0 Frontend Admin Panel Static Integrity Checks', () => {
  it('has valid HTML tags in logs.js, working template CRUD handlers, no clearAllCaches recursion, and balanced divs in admin.js', () => {
    const logsSrc = readFileSync('public/static/js/pages/admin-modules/logs.js', 'utf8');
    expect(logsSrc).not.toMatch(/<\s+(button|option|span)\b/i);

    const tplSrc = readFileSync('public/static/js/pages/admin-modules/templates.js', 'utf8');
    expect(tplSrc).toContain('window.showTemplateModal');
    expect(tplSrc).toContain('window.editTemplate');
    expect(tplSrc).toContain('window.deleteTemplate');
    expect(tplSrc).toContain('window.previewTemplate');
    expect(tplSrc).toContain('window.saveTemplate');

    const settingsSrc = readFileSync('public/static/js/pages/admin-modules/settings.js', 'utf8');
    expect(settingsSrc).not.toContain('window.parent.clearAllCaches');

    const adminSrc = readFileSync('public/static/js/pages/admin.js', 'utf8');
    const m = adminSrc.match(/const innerContent = `([\s\S]*?)`;\s*\n\s*return renderAdminLayout/);
    expect(m).not.toBeNull();
    const html = m![1];
    const opens = (html.match(/<div\b/gi) || []).length;
    const closes = (html.match(/<\/div\s*>/gi) || []).length;
    expect(opens).toBe(closes);
    expect(html).toContain('id="template-modal"');
    expect(html).toContain('id="template-preview-modal"');
  });
});
