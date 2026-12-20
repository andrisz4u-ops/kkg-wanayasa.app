// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Hono } from 'hono';
import app from '../src/index';
import admin from '../src/routes/admin';
import sekolah from '../src/routes/sekolah';
import templates from '../src/routes/templates';
import dashboard from '../src/routes/dashboard';
import { resetRateLimits } from '../src/lib/ratelimit';
import { validateOutboundAiUrl, fetchNoRedirect } from '../src/lib/url-safety';
import { getAuditLogs } from '../src/lib/audit';
import { encrypt } from '../src/lib/crypto';
import { AIService } from '../src/services/ai';
import { migratedDatabase } from './helpers/migrated-db';
import { avatar } from '../public/static/js/utils.js';

const ENC_KEY = 'fixture-encryption-key-for-p05-hotfix';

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
    cookie = 'session=admin-p05',
    body,
    extraEnv = {},
  }: { method?: string; cookie?: string; body?: any; extraEnv?: Record<string, any> } = {}
) {
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  const init: RequestInit = { method, headers };
  if (body !== undefined) {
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
  db.sqlite.exec(`
    INSERT INTO sekolah(id, nama, npsn, tipe, is_sekretariat, keterangan) VALUES
      (610, 'SDN 1 Hotfix', '20206101', 'negeri', 1, 'Sekolah inti gugus'),
      (611, 'SDN 2 Hotfix', '20206102', 'negeri', 0, 'Sekolah imbas');
    INSERT INTO users(id, nama, email, password_hash, role, role_label, sekolah, sekolah_id, is_approved, is_active) VALUES
      (910, 'Admin Hotfix', 'admin910@test.local', 'hash', 'admin', 'admin', 'SDN 1 Hotfix', 610, 1, 1),
      (911, 'Pending Aktif', 'pend911@test.local', 'hash', 'user', 'user', 'SDN 1 Hotfix', 610, 0, 1),
      (912, 'Pending Nonaktif', 'pend912@test.local', 'hash', 'user', 'user', 'SDN 1 Hotfix', 610, 0, 0),
      (913, 'Guru Nonaktif', 'guru913@test.local', 'hash', 'user', 'user', 'SDN 2 Hotfix', 611, 1, 0);
    INSERT INTO sessions(id, user_id, expires_at) VALUES
      ('admin-p05', 910, datetime('now', '+1 day'));
  `);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe('P0.5 SSRF Edge Cases & AI Runtime Hardening', () => {
  it('blocks IPv6-mapped hex, NAT64, and trailing-dot internal/loopback hosts', () => {
    const blocked = [
      'https://[::ffff:127.0.0.1]/v1',
      'https://[::ffff:169.254.169.254]/v1',
      'https://[::ffff:0:127.0.0.1]/v1',
      'https://[64:ff9b::127.0.0.1]/v1',
      'https://[::127.0.0.1]/v1',
      'https://localhost./v1',
      'https://metadata.google.internal./v1',
      'https://service.local./v1',
    ];
    for (const u of blocked) {
      expect(validateOutboundAiUrl(u, { ENVIRONMENT: 'production' }).ok, `Expected blocked: ${u}`).toBe(false);
    }
    expect(validateOutboundAiUrl('https://api.openai.com/v1', { ENVIRONMENT: 'production' }).ok).toBe(true);
  });

  it('rejects Bedrock extra_body.region host injection at runtime', async () => {
    const enc = await encrypt('sk-bedrock-test', { ENCRYPTION_KEY: ENC_KEY });
    db.sqlite.prepare(`
      INSERT INTO ai_providers(id, name, slug, api_type, base_url, model, api_key, priority, is_active, extra_body, capability)
      VALUES (990, 'Bad Bedrock', 'bad-bedrock', 'bedrock', '', 'anthropic.claude-3', ?, 1, 1, '{"region":"evil.example#"}', 'text')
    `).run(enc);

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const ai = new AIService({ ENCRYPTION_KEY: ENC_KEY, ENVIRONMENT: 'production' });
    await ai.loadProviders(db as any);
    await expect(ai.generateText('Halo', 'bad-bedrock')).rejects.toThrow(/region AWS Bedrock tidak valid/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('blocks api_type switch from gemini_sdk to openai_compat with unsafe stored base_url and filters image providers from /api/ai-providers/active', async () => {
    db.sqlite.prepare(`
      INSERT INTO ai_providers(id, name, slug, api_type, base_url, model, api_key, priority, is_active, capability) VALUES
        (991, 'Gemini Trick', 'gemini-trick', 'gemini_sdk', 'http://127.0.0.1:8080/v1', 'gemini-2.5', 'k', 1, 1, 'text'),
        (992, 'Vultr Image', 'vultr-img', 'openai_compat', 'https://api.vultrinference.com/v1', 'z-image-turbo', 'k', 2, 1, 'image')
    `).run();

    const switchRes = await req('/api/admin/ai-providers/991', {
      method: 'PUT',
      body: { api_type: 'openai_compat' },
    });
    expect(switchRes.status).toBe(400);

    const activeRes = await app.request('/api/ai-providers/active', {}, { DB: db as any, ENVIRONMENT: 'production' } as any);
    expect(activeRes.status).toBe(200);
    const activeList: any[] = ((await activeRes.json()) as any).data;
    expect(activeList.some((p) => p.slug === 'vultr-img')).toBe(false);
    expect(activeList.some((p) => p.slug === 'gemini-trick')).toBe(true);
  });
});

describe('P0.5 Templates, Sekolah, CP, Users & Audit Logs Hardening', () => {
  it('validates template variables against XSS, excludes org auto-tokens, and guards preview prototype lookup', async () => {
    const xssRes = await req('/api/templates', {
      method: 'POST',
      body: { nama: 'Bad Tpl', jenis: 'undangan', konten: 'Halo', variables: ['ok_var', 'bad"><script>alert(1)</script>'] },
    });
    expect(xssRes.status).toBe(400);

    const createRes = await req('/api/templates', {
      method: 'POST',
      body: { nama: 'Surat Bersih', jenis: 'undangan', konten: 'Kepada {{nama_kkg}} jumlah {{jumlah}} dan {{toString}}' },
    });
    expect(createRes.status).toBe(201);
    const tplId = ((await createRes.json()) as any).data.id;
    const row: any = db.sqlite.prepare('SELECT variables FROM surat_templates WHERE id=?').get(tplId);
    const vars = JSON.parse(row.variables);
    expect(vars).not.toContain('nama_kkg');
    expect(vars).toContain('jumlah');

    const prevRes = await req(`/api/templates/${tplId}/preview`, {
      method: 'POST',
      body: { data: { jumlah: 0 } },
    });
    expect(prevRes.status).toBe(200);
    const preview = ((await prevRes.json()) as any).data.preview;
    expect(preview).toContain('jumlah 0');
    expect(preview).toContain('[toString]');
    expect(preview).not.toContain('native code');
  });

  it('preserves sekolah keterangan on PUT, allows R2_PUBLIC_URL kop surat, and keeps sekretariat atomic on failed POST', async () => {
    const putRes = await req('/api/sekolah/610', {
      method: 'PUT',
      body: { nama: 'SDN 1 Hotfix', npsn: '20206101', tipe: 'negeri', is_sekretariat: true, kop_surat_url: 'https://cdn.example.com/kop-surat/610.png' },
    });
    expect(putRes.status).toBe(200);
    const row: any = db.sqlite.prepare('SELECT keterangan, kop_surat_url FROM sekolah WHERE id=610').get();
    expect(row.keterangan).toBe('Sekolah inti gugus');
    expect(row.kop_surat_url).toBe('https://cdn.example.com/kop-surat/610.png');

    // Duplicate NPSN POST with is_sekretariat=true must NOT wipe school 610's is_sekretariat
    const dupRes = await req('/api/sekolah', {
      method: 'POST',
      body: { nama: 'SDN Duplikat', npsn: '20206101', tipe: 'negeri', is_sekretariat: true },
    });
    expect(dupRes.status).toBe(400);
    const sek610: any = db.sqlite.prepare('SELECT is_sekretariat FROM sekolah WHERE id=610').get();
    expect(sek610.is_sekretariat).toBe(1);
  });

  it('validates CP fase/elemen_json/409 conflict on PUT and blocks alias reset', async () => {
    await req('/api/admin/cp', { method: 'POST', body: { mata_pelajaran: 'Mapel Satu', fase: 'Fase A', teks_cp: 'Teks 1' } });
    await req('/api/admin/cp', { method: 'POST', body: { mata_pelajaran: 'Mapel Dua', fase: 'Fase B', teks_cp: 'Teks 2' } });
    const cp2: any = db.sqlite.prepare("SELECT id FROM capaian_pembelajaran WHERE mata_pelajaran='Mapel Dua'").get();

    const conflictPut = await req(`/api/admin/cp/${cp2.id}`, {
      method: 'PUT',
      body: { mata_pelajaran: 'Mapel Satu', fase: 'Fase A' },
    });
    expect(conflictPut.status).toBe(409);

    const badFase = await req(`/api/admin/cp/${cp2.id}`, { method: 'PUT', body: { fase: 'Fase Z' } });
    expect(badFase.status).toBe(400);

    const badJson = await req(`/api/admin/cp/${cp2.id}`, { method: 'PUT', body: { elemen_json: '{bad json' } });
    expect(badJson.status).toBe(400);

    const aliasReset = await req('/api/admin/cp/reset', { method: 'POST', body: { mata_pelajaran: 'IPAS', fase: 'Fase B' } });
    expect(aliasReset.status).toBe(404);
  });

  it('excludes soft-deleted users from pending/stats/members, logs LOGS_CLEANUP, and filters audit logs in WIB', async () => {
    const pendingRes = await req('/api/admin/users/pending');
    const pendingList: any[] = ((await pendingRes.json()) as any).data;
    expect(pendingList.map((u) => u.id)).toEqual([911]);

    const statsRes = await req('/api/admin/users/approval-stats');
    expect(((await statsRes.json()) as any).data.pending).toBe(1);

    const membersRes = await req('/api/dashboard/members');
    expect(((await membersRes.json()) as any).data.total).toBe(1); // 910 approved & active only (excludes pending 911 & soft-deleted)

    const cleanRes = await req('/api/admin/logs/cleanup', { method: 'POST', body: { days_to_keep: 90 } });
    expect(cleanRes.status).toBe(200);
    const cleanupAudit: any = db.sqlite.prepare("SELECT action FROM audit_logs WHERE action='LOGS_CLEANUP'").get();
    expect(cleanupAudit).toBeDefined();

    // 2026-06-10 01:00 WIB == 2026-06-09 18:00:00 UTC
    db.sqlite.exec(`INSERT INTO audit_logs(user_id, action, created_at) VALUES (910, 'WIB_MIDNIGHT_TEST', '2026-06-09 18:00:00');`);
    const wibLogs = await getAuditLogs(db as any, { startDate: '2026-06-10', endDate: '2026-06-10' });
    expect(wibLogs.logs.some((l) => l.action === 'WIB_MIDNIGHT_TEST')).toBe(true);
  });
});

describe('P0.5 Frontend Safety & Static Regression Guards', () => {
  it('sanitizes avatar() URLs and initials against XSS', () => {
    const evilUrlAvatar = avatar('Budi', 'md', 'javascript:alert(1)');
    expect(evilUrlAvatar).not.toContain('javascript:');
    expect(evilUrlAvatar).not.toContain('<img');

    const evilInitials = avatar('<script>', 'md', null);
    expect(evilInitials).not.toContain('<script');
    expect(evilInitials).toContain('&lt;');
  });

  it('has ZERO unawaited confirm() calls in main.js and all admin-modules', () => {
    const files = [
      'public/static/js/main.js',
      ...readdirSync('public/static/js/pages/admin-modules')
        .filter((f) => f.endsWith('.js'))
        .map((f) => join('public/static/js/pages/admin-modules', f)),
    ];
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      const badMatches = src.match(/if\s*\(\s*!\s*confirm\s*\(/g);
      expect(badMatches, `Unawaited confirm() found in ${file}`).toBeNull();
    }
  });

  it('verifies key P0.5 fixes across users.js, dashboard.js, settings.js, main.js, and admin.js', () => {
    const usersSrc = readFileSync('public/static/js/pages/admin-modules/users.js', 'utf8');
    expect(usersSrc).toContain('cb.dataset.userId');

    const dashSrc = readFileSync('public/static/js/pages/admin-modules/dashboard.js', 'utf8');
    expect(dashSrc.indexOf('iframe.onload = triggerPrint')).toBeLessThan(dashSrc.indexOf('doc.open()'));

    const settingsSrc = readFileSync('public/static/js/pages/admin-modules/settings.js', 'utf8');
    expect(settingsSrc).toContain("new CustomEvent('settings-updated', { detail: publicSettings })");
    expect(settingsSrc).toContain('window.quickSaveCurrentTheme');

    const mainSrc = readFileSync('public/static/js/main.js', 'utf8');
    expect(mainSrc).toContain("escapeHtml(e?.message || 'Unknown Error')");

    const adminSrc = readFileSync('public/static/js/pages/admin.js', 'utf8');
    expect(adminSrc).not.toContain('hover:bg-slate-800/60');
    expect(adminSrc).toContain('id="ai-image-test-modal" role="dialog" aria-modal="true" aria-labelledby="ai-img-test-title"');
  });

  it('never uses redirect: "error" in src/ (workerd compatibility_date 2024-09-23 guard) and fetchNoRedirect blocks 3xx', async () => {
    const walkTs = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkTs(p));
        else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(p);
      }
      return out;
    };
    for (const file of walkTs('src')) {
      const src = readFileSync(file, 'utf8');
      expect(src, `Unsupported redirect:'error' in ${file}`).not.toMatch(/redirect\s*:\s*['"]error['"]/);
    }

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'http://169.254.169.254/latest' } }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchNoRedirect('https://api.example.com/v1/models')).rejects.toThrow(/Redirect HTTP 302/);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://api.example.com/v1/models', expect.objectContaining({ redirect: 'manual' }));

    const okRes = await fetchNoRedirect('https://api.example.com/v1/models');
    expect(okRes.status).toBe(200);
  });

  it('fetch-models rotates past failing key #1 to valid key #2 in multi-key pool and checkLive does not mislabel TypeError as 401', async () => {
    const encPool = await encrypt(JSON.stringify(['rv_dead_key_1', 'rv_live_key_2']), { ENCRYPTION_KEY: ENC_KEY });
    db.sqlite.prepare(`
      INSERT INTO ai_providers(id, name, slug, api_type, base_url, model, api_key, priority, is_active, capability)
      VALUES (993, 'River Pool', 'river-pool', 'openai_compat', 'https://api.river.ai/v1', 'deepseek-v4', ?, 1, 1, 'text')
    `).run(encPool);

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('{"error":"bad key 1"}', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: 'model-a' }, { id: 'model-b' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await req('/api/admin/ai-providers/fetch-models', {
      method: 'POST',
      body: { provider_id: 993, base_url: 'https://api.river.ai/v1', api_type: 'openai_compat', api_key: 'rv_d****ey_1\nrv_l****ey_2' },
    });
    expect(res.status).toBe(200);
    const json: any = await res.json();
    expect(json.data.models).toEqual(['model-a', 'model-b']);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // checkLive must NOT misclassify generic TypeError("Invalid redirect value") as 401 Unauthorized
    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new TypeError('Invalid redirect value'));
    const ai = new AIService({ ENCRYPTION_KEY: ENC_KEY, ENVIRONMENT: 'production' });
    const check = await ai.checkLive(db as any, 993);
    expect(check.ok).toBe(false);
    expect(check.keys_detail?.[0]?.status).toBe('error');
    expect(check.keys_detail?.[0]?.error).not.toContain('401 Unauthorized');
  });
});
