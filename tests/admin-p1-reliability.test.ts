// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import admin from '../src/routes/admin';
import sekolah from '../src/routes/sekolah';
import { getCurrentUser } from '../src/lib/auth';
import { encrypt, decrypt } from '../src/lib/crypto';
import { AIService, parseKeyPool } from '../src/services/ai';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

const ENC_KEY = 'fixture-encryption-key-for-p1-reliability';

let db: ReturnType<typeof migratedDatabase>;
const mounted = new Hono()
  .route('/api/admin', admin)
  .route('/api/sekolah', sekolah);

function req(
  path: string,
  {
    method = 'GET',
    cookie = 'session=admin-p1',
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
  db.sqlite.exec(`
    INSERT INTO sekolah(id, nama, npsn, tipe, is_sekretariat) VALUES
      (500, 'SDN 1 P1 Test', '20205001', 'negeri', 1),
      (501, 'SDN 2 P1 Test', '20205002', 'negeri', 0);
    INSERT INTO users(id, nama, email, password_hash, role, role_label, sekolah, sekolah_id, is_approved, is_active) VALUES
      (700, 'Admin P1', 'admin700@test.local', 'hash', 'admin', 'admin', 'SDN 1 P1 Test', 500, 1, 1),
      (701, 'Guru Aktif P1', 'guru701@test.local', 'hash', 'user', 'user', 'SDN 1 P1 Test', 500, 1, 1),
      (702, 'Pending A', 'pend702@test.local', 'hash', 'user', 'user', 'SDN 2 P1 Test', 501, 0, 1),
      (703, 'Pending B', 'pend703@test.local', 'hash', 'user', 'user', 'SDN 2 P1 Test', 501, 0, 1);
    INSERT INTO sessions(id, user_id, expires_at) VALUES
      ('admin-p1', 700, datetime('now', '+1 day')),
      ('guru-p1', 701, datetime('now', '+1 day'));
  `);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  db.close();
  vi.restoreAllMocks();
});

describe('P1 Users & Approval Reliability', () => {
  it('populates sekolah_id when creating a user via POST /admin/users', async () => {
    const res = await req('/api/admin/users', {
      method: 'POST',
      body: {
        nama: 'Guru Baru',
        email: 'baru710@test.local',
        password: 'Password123',
        role: 'user',
        sekolah: 'sdn 2 p1 test',
      },
    });
    expect(res.status).toBe(201);
    const created: any = db.sqlite.prepare("SELECT sekolah, sekolah_id FROM users WHERE email='baru710@test.local'").get();
    expect(created.sekolah_id).toBe(501);
  });

  it('soft-deletes active users and immediately revokes sessions without breaking FK history', async () => {
    expect(await getCurrentUser(db as any, 'guru-p1')).not.toBeNull();
    const res = await req('/api/admin/users/701', { method: 'DELETE' });
    expect(res.status).toBe(200);

    const row: any = db.sqlite.prepare('SELECT id, is_active FROM users WHERE id=701').get();
    expect(row).toEqual({ id: 701, is_active: 0 });
    expect(await getCurrentUser(db as any, 'guru-p1')).toBeNull();
  });

  it('accurately counts bulk-approve changes and atomically bulk-rejects only unapproved non-privileged users', async () => {
    // Bulk approve: 701 already approved, 702 pending -> should report approved: 1
    const approveRes = await req('/api/admin/users/bulk-approve', {
      method: 'POST',
      body: { user_ids: [701, 702] },
    });
    expect(approveRes.status).toBe(200);
    expect(((await approveRes.json()) as any).data.approved).toBe(1);

    // Bulk reject: 700 (admin), 701 (approved), 703 (pending) -> only 703 deleted
    const rejectRes = await req('/api/admin/users/bulk-reject', {
      method: 'POST',
      body: { user_ids: [700, 701, 703], reason: 'Duplikat' },
    });
    expect(rejectRes.status).toBe(200);
    expect(((await rejectRes.json()) as any).data.rejected).toBe(1);
    expect(db.sqlite.prepare('SELECT id FROM users WHERE id=700').get()).toBeDefined();
    expect(db.sqlite.prepare('SELECT id FROM users WHERE id=701').get()).toBeDefined();
    expect(db.sqlite.prepare('SELECT id FROM users WHERE id=703').get()).toBeUndefined();
  });
});

describe('P1 Sekolah Rename Cascade, Delete Guard & R2 Kop Surat Upload', () => {
  it('cascades school rename to users, enforces single sekretariat, and blocks deleting schools with active teachers', async () => {
    const renameRes = await req('/api/sekolah/500', {
      method: 'PUT',
      body: { nama: 'SDN 1 P1 Baru', npsn: '20205001', tipe: 'negeri', is_sekretariat: false },
    });
    expect(renameRes.status).toBe(200);
    const guru: any = db.sqlite.prepare('SELECT sekolah, sekolah_id FROM users WHERE id=701').get();
    expect(guru).toEqual({ sekolah: 'SDN 1 P1 Baru', sekolah_id: 500 });

    // Switching sekretariat to 501 clears any others
    await req('/api/sekolah/501', {
      method: 'PUT',
      body: { nama: 'SDN 2 P1 Test', npsn: '20205002', tipe: 'negeri', is_sekretariat: true },
    });
    const sekCount: any = db.sqlite.prepare('SELECT COUNT(*) as cnt FROM sekolah WHERE is_sekretariat = 1').get();
    expect(sekCount.cnt).toBe(1);

    // Deleting school 500 while active teacher 701 is assigned -> 409 Conflict
    const blockedDel = await req('/api/sekolah/500', { method: 'DELETE' });
    expect(blockedDel.status).toBe(409);

    // Create empty school and delete cleanly
    const created = await req('/api/sekolah', {
      method: 'POST',
      body: { nama: 'SDN Kosong', tipe: 'swasta' },
    });
    const emptyId = ((await created.json()) as any).data.id;
    expect((await req(`/api/sekolah/${emptyId}`, { method: 'DELETE' })).status).toBe(200);
  });

  it('uploads verified PNG kop surat to R2 and cleans up replaced R2 object', async () => {
    const putMock = vi.fn(async () => ({}));
    const deleteMock = vi.fn(async () => {});
    const mockStorage = { put: putMock, delete: deleteMock } as any;

    db.sqlite.prepare("UPDATE sekolah SET kop_surat_url = '/api/files/kop-surat/old.png' WHERE id = 500").run();

    // Real minimal PNG magic header bytes
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const fd = new FormData();
    fd.append('kop_surat', new File([pngBytes], 'kop.png', { type: 'image/png' }));

    const res = await req('/api/sekolah/500/kop-surat', {
      method: 'POST',
      body: fd,
      extraEnv: { STORAGE: mockStorage },
    });
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.data.kop_surat_url).toMatch(/^\/api\/files\/kop-surat\/.+\.png$/);
    expect(putMock).toHaveBeenCalledTimes(1);
    expect(deleteMock).toHaveBeenCalledWith('kop-surat/old.png');
  });
});

describe('P1 D1 Analytics & CP Batching Integrity', () => {
  it('returns error_logs_24h on /dashboard and merges case-insensitive school names on /analytics/schools', async () => {
    db.sqlite.exec(`
      INSERT INTO audit_logs(user_id, action, created_at) VALUES (700, 'AI_ERROR_TIMEOUT', datetime('now'));
      INSERT INTO ai_generation_logs(user_id, user_nama, sekolah, feature_type, created_at) VALUES
        (701, 'Guru Aktif P1', 'sdn 1 p1 test', 'RPP', datetime('now')),
        (701, 'Guru Aktif P1', 'SDN 1 P1 Test', 'ASESMEN', datetime('now'));
    `);

    const dashRes = await req('/api/admin/dashboard?period=7');
    expect(dashRes.status).toBe(200);
    const dashData: any = ((await dashRes.json()) as any).data;
    expect(dashData.analytics.error_logs_24h).toBe(1);
    expect(dashData.analytics.period_days).toBe(7);

    const analyticsRes = await req('/api/admin/analytics/schools?month=all');
    expect(analyticsRes.status).toBe(200);
    const lb: any[] = ((await analyticsRes.json()) as any).data.leaderboard;
    const sdn1Rows = lb.filter((r) => r.nama.toLowerCase() === 'sdn 1 p1 test');
    expect(sdn1Rows.length).toBe(1);
    expect(sdn1Rows[0].total_all).toBe(2);
    expect(sdn1Rows[0].total_rpp).toBe(1);
    expect(sdn1Rows[0].total_asesmen).toBe(1);
  });

  it('breaks out all 6 real AI modules (CP, RPP, Asesmen, Program, Slide, TTS), teacher participation, and drill-down teachers on /analytics/schools', async () => {
    db.sqlite.exec(`
      INSERT INTO sekolah(id, nama, npsn, tipe) VALUES (810, 'SDN Taringgul Uji', '20217469', 'negeri');
      INSERT INTO users(id, nama, email, password_hash, role, role_label, sekolah, is_approved, is_active) VALUES
        (811, 'Ibu Husni', 'husni@test.id', 'hash', 'user', 'user', 'SDN Taringgul Uji', 1, 1),
        (812, 'Pak Budi', 'budi@test.id', 'hash', 'user', 'user', 'SDN Taringgul Uji', 1, 1),
        (813, 'Ibu Sari', 'sari@test.id', 'hash', 'user', 'user', 'SDN Taringgul Uji', 1, 1),
        (814, 'Pak Dedi', 'dedi@test.id', 'hash', 'user', 'user', 'SDN Taringgul Uji', 1, 1);
      INSERT INTO ai_generation_logs(user_id, user_nama, sekolah, feature_type, mata_pelajaran, created_at) VALUES
        (811, 'Ibu Husni', 'SDN Taringgul Uji', 'ANALISIS_CP', 'Matematika', datetime('now')),
        (811, 'Ibu Husni', 'SDN Taringgul Uji', 'ANALISIS_CP', 'IPAS', datetime('now')),
        (811, 'Ibu Husni', 'SDN Taringgul Uji', 'PROGRAM_SEKOLAH', 'literasi', datetime('now')),
        (811, 'Ibu Husni', 'SDN Taringgul Uji', 'PROGRAM_SEKOLAH_SECTION', '7kaih_bab1', datetime('now')),
        (811, 'Ibu Husni', 'SDN Taringgul Uji', 'PROGRAM_SEKOLAH_SECTION', '7kaih_bab2', datetime('now')),
        (811, 'Ibu Husni', 'SDN Taringgul Uji', 'TTS', 'IPA', datetime('now')),
        (812, 'Pak Budi', 'SDN Taringgul Uji', 'RPP', 'Bahasa Indonesia', datetime('now')),
        (812, 'Pak Budi', 'SDN Taringgul Uji', 'ASESMEN', 'Matematika', datetime('now')),
        (812, 'Pak Budi', 'SDN Taringgul Uji', 'SLIDE', 'IPAS', datetime('now'));
    `);

    const res = await req('/api/admin/analytics/schools?month=all');
    expect(res.status).toBe(200);
    const payload: any = ((await res.json()) as any).data;
    const row = payload.leaderboard.find((s: any) => s.nama === 'SDN Taringgul Uji');
    expect(row).toBeDefined();
    // 7kaih_bab2 is deduplicated -> total 8 processes, 0 in total_other
    expect(row.total_all).toBe(8);
    expect(row.total_cp).toBe(2);
    expect(row.total_rpp).toBe(1);
    expect(row.total_asesmen).toBe(1);
    expect(row.total_program).toBe(2);
    expect(row.total_slide).toBe(1);
    expect(row.total_tts).toBe(1);
    expect(row.total_other).toBe(0);
    expect(row.active_teachers_count).toBe(2);
    expect(row.registered_teachers_count).toBe(4);
    expect(row.participation_pct).toBe(50);
    expect(row.top_teacher).toEqual({ nama: 'Ibu Husni', count: 5 });
    expect(row.teachers).toHaveLength(2);
    expect(row.teachers[0]).toMatchObject({
      nama: 'Ibu Husni',
      total_all: 5,
      total_cp: 2,
      total_program: 2,
      total_tts: 1,
    });
    expect(row.teachers[1]).toMatchObject({
      nama: 'Pak Budi',
      total_all: 3,
      total_rpp: 1,
      total_asesmen: 1,
      total_slide: 1,
    });
    expect(payload.summary.total_cp).toBeGreaterThanOrEqual(2);
    expect(payload.summary.total_program).toBeGreaterThanOrEqual(2);
    expect(payload.summary.total_tts).toBeGreaterThanOrEqual(1);
    expect(payload.summary.total_other).toBe(0);
    expect(payload.summary.active_teachers_count).toBeGreaterThanOrEqual(2);
  });

  it('returns 409 on duplicate POST /admin/cp, batches canonical reset_all, and returns 404 for unknown custom subject reset', async () => {
    const first = await req('/api/admin/cp', {
      method: 'POST',
      body: { mata_pelajaran: 'Mapel Khusus P1', fase: 'Fase A', teks_cp: 'Teks CP Awal' },
    });
    expect(first.status).toBe(201);

    const dup = await req('/api/admin/cp', {
      method: 'POST',
      body: { mata_pelajaran: 'Mapel Khusus P1', fase: 'Fase A', teks_cp: 'Teks CP Timpa' },
    });
    expect(dup.status).toBe(409);

    const unknownReset = await req('/api/admin/cp/reset', {
      method: 'POST',
      body: { mata_pelajaran: 'Mapel Khusus P1', fase: 'Fase A' },
    });
    expect(unknownReset.status).toBe(404);

    const resetAll = await req('/api/admin/cp/reset', {
      method: 'POST',
      body: { reset_all: true },
    });
    expect(resetAll.status).toBe(200);
    // Alias keys like 'IPAS' or 'PAIBP' must not be seeded as duplicate rows
    const aliasRow = db.sqlite.prepare("SELECT id FROM capaian_pembelajaran WHERE mata_pelajaran IN ('IPAS', 'PAIBP', 'Koding KA')").get();
    expect(aliasRow).toBeUndefined();
  });
});

describe('P1 AI Multi-Key Pool Reconciliation & Runtime Circuit Breaker', () => {
  it('preserves distinct keys sharing prefix/suffix or short <=8 char masks on PUT /ai-providers/:id', async () => {
    const keys = ['sk-prod-alpha-9999', 'sk-prod-bravo-9999', 'short1', 'short2'];
    const encrypted = await encrypt(JSON.stringify(keys), { ENCRYPTION_KEY: ENC_KEY });
    db.sqlite.prepare(`
      INSERT INTO ai_providers(id, name, slug, api_type, base_url, model, api_key, is_active)
      VALUES (960, 'Pool Test', 'pool-test', 'openai_compat', 'https://api.openai.com/v1', 'gpt-4o', ?, 1)
    `).run(encrypted);

    // Frontend submits masked lines exactly as GET /ai-providers displays them
    const maskedPayload = 'sk-p****9999\nsk-p****9999\n****\n****';
    const putRes = await req('/api/admin/ai-providers/960', {
      method: 'PUT',
      body: { name: 'Pool Test Renamed', api_key: maskedPayload },
    });
    expect(putRes.status).toBe(200);

    const stored: any = db.sqlite.prepare('SELECT api_key FROM ai_providers WHERE id=960').get();
    const decrypted = await decrypt(stored.api_key, { ENCRYPTION_KEY: ENC_KEY });
    expect(parseKeyPool(decrypted)).toEqual(keys);
  });

  it('persists runtime failure to D1 and demotes the failed provider on subsequent failover calls', async () => {
    const key1 = await encrypt('sk-primary-key', { ENCRYPTION_KEY: ENC_KEY });
    const key2 = await encrypt('sk-backup-key', { ENCRYPTION_KEY: ENC_KEY });
    db.sqlite.prepare(`
      INSERT INTO ai_providers(id, name, slug, api_type, base_url, model, api_key, priority, is_active, capability) VALUES
        (970, 'Primary Failing', 'primary-fail', 'openai_compat', 'https://primary.example/v1', 'm1', ?, 1, 1, 'text'),
        (971, 'Secondary Healthy', 'secondary-ok', 'openai_compat', 'https://secondary.example/v1', 'm2', ?, 2, 1, 'text')
    `).run(key1, key2);

    const calledUrls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calledUrls.push(String(url));
      if (String(url).includes('primary.example')) {
        return new Response('Upstream 503', { status: 503 });
      }
      return new Response(JSON.stringify({
        choices: [{ message: { content: 'OK from secondary' } }],
        usage: { total_tokens: 12 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    const ai = new AIService({ ENCRYPTION_KEY: ENC_KEY });
    await ai.loadProviders(db as any);

    // First call tries primary (capability NULL was NOT dropped!), fails over to secondary, and marks primary last_check_ok = -1
    const first = await ai.generateText('Halo');
    expect(first.content).toBe('OK from secondary');
    expect(calledUrls[0]).toContain('primary.example');
    expect(calledUrls[1]).toContain('secondary.example');

    // Wait briefly for fire-and-forget health update
    await new Promise((r) => setTimeout(r, 20));
    const primaryRow: any = db.sqlite.prepare('SELECT last_check_ok, last_error FROM ai_providers WHERE id=970').get();
    expect(primaryRow.last_check_ok).toBe(-1);
    expect(primaryRow.last_error).toContain('503');

    // Second call (even on fresh AIService loaded from D1!) goes straight to secondary first
    calledUrls.length = 0;
    const ai2 = new AIService({ ENCRYPTION_KEY: ENC_KEY });
    await ai2.loadProviders(db as any);
    const second = await ai2.generateText('Halo lagi');
    expect(second.content).toBe('OK from secondary');
    expect(calledUrls).toHaveLength(1);
    expect(calledUrls[0]).toContain('secondary.example');
  });
});

describe('P1 Frontend Lifecycle & Navigation Static Checks', () => {
  it('cleans up dashboard refresh on route leave/logout and guards router/operator flows', () => {
    const mainSrc = readFileSync('public/static/js/main.js', 'utf8');
    expect(mainSrc).toContain('window.stopDashboardAutoRefresh?.()');
    expect(mainSrc).toContain("localStorage.removeItem('admin_panel_mode')");

    const routerSrc = readFileSync('public/static/js/router.js', 'utf8');
    expect(routerSrc).toContain('let _routerBound = false');
    expect(routerSrc).toContain('window.history.replaceState');
    expect(routerSrc).toContain('window.switchAdminTab(nextTab, { pushHistory: false })');

    const dashSrc = readFileSync('public/static/js/pages/admin-modules/dashboard.js', 'utf8');
    expect(dashSrc).toContain('if (isOperatorMode())');
    expect(dashSrc).toContain('document.hidden');
    expect(dashSrc).toContain("month || monthSelect.value || data.selected_month");
  });
});
