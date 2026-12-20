// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import filesRoutes from '../src/routes/files';
import sertifikatRoutes from '../src/routes/sertifikat';
import guruRoutes from '../src/routes/guru';
import profileRoutes from '../src/routes/profile';
import { AIService } from '../src/services/ai';
import { recordAIGeneration, extractAiMetaTelemetry } from '../src/lib/telemetry';
import { PERMISSIONS, hasPermission } from '../src/lib/permissions';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

const ENV_STUB = {
  ENVIRONMENT: 'development',
  ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CERT_SIGNING_SECRET: 'wave1-enterprise-secret-0123456789abcdef',
};

describe('Wave 1 Enterprise P0 Hardening & Reliability Contracts', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;
  let r2Store: Map<string, Uint8Array>;
  let storageMock: any;

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    r2Store = new Map();
    storageMock = {
      put: vi.fn(async (key: string, data: ArrayBuffer | Uint8Array) => {
        r2Store.set(key, data instanceof Uint8Array ? data : new Uint8Array(data));
      }),
      get: vi.fn(async (key: string) => {
        const bytes = r2Store.get(key);
        if (!bytes) return null;
        return {
          body: new Response(Buffer.from(bytes)).body,
          httpMetadata: { contentType: 'image/png' },
          writeHttpMetadata: (h: Headers) => h.set('content-type', 'image/png'),
        };
      }),
      delete: vi.fn(async (key: string) => {
        r2Store.delete(key);
      }),
    };

    db.sqlite.exec(`
      INSERT INTO users (id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active) VALUES
        (950, 'Admin Gugus', 'admin-w1@test.id', 'hash', 'admin', 'admin', 'admin', 'SDN 1 Uji', 1, 1),
        (951, 'Ketua KKG', 'ketua-w1@test.id', 'hash', 'user', 'user', 'ketua_kkg', 'SDN 1 Uji', 1, 1),
        (952, 'Pengawas Pembina', 'pengawas-w1@test.id', 'hash', 'user', 'user', 'pengawas', 'Korwil', 1, 1),
        (953, 'Guru Biasa', 'guru-w1@test.id', 'hash', 'user', 'user', 'user', 'SDN 1 Uji', 1, 1);

      INSERT INTO sessions (id, user_id, expires_at) VALUES
        ('sess-w1-admin', 950, datetime('now', '+1 day')),
        ('sess-w1-ketua', 951, datetime('now', '+1 day')),
        ('sess-w1-pengawas', 952, datetime('now', '+1 day')),
        ('sess-w1-guru', 953, datetime('now', '+1 day'));

      INSERT INTO kegiatan (id, nama_kegiatan, tanggal, tempat, alokasi_jp, created_by) VALUES
        (9501, 'Lokakarya SoD Uji', '2026-12-15', 'SDN 1 Uji', 4, 950);
    `);

    app = new Hono();
    app.route('/api/files', filesRoutes);
    app.route('/api/sertifikat', sertifikatRoutes);
    app.route('/api/guru', guruRoutes);
    app.route('/api/profile', profileRoutes);
  });

  afterEach(() => {
    db.close();
    vi.restoreAllMocks();
  });

  const envObj = () => ({ ...ENV_STUB, DB: db as any, STORAGE: storageMock });

  it('blocks unauthenticated/public access to private/signatures/* R2 objects on /api/files/*', async () => {
    r2Store.set('private/signatures/pengawas_signature_test.png', new Uint8Array([137, 80, 78, 71]));
    const res = await app.request('/api/files/private/signatures/pengawas_signature_test.png', {}, envObj());
    expect(res.status).toBe(404);
    expect(storageMock.get).not.toHaveBeenCalled();
  });

  it('enforces Separation of Duties: same account cannot sign both Ketua and Pengawas, operator has no sign_ketua, and admin cannot clear Pengawas PIN', async () => {
    expect(hasPermission('operator', PERMISSIONS.SERTIFIKAT_SIGN_KETUA)).toBe(false);

    // Pengawas sets their own 6-digit PIN
    const setPin = await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess-w1-pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Drs. Pengawas, M.Pd', pin: '654321' }),
    }, envObj());
    expect(setPin.status).toBe(200);

    // Admin attempting to wipe Pengawas PIN must be forbidden (403)
    const wipePin = await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess-w1-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Drs. Pengawas, M.Pd', clear_pin: true }),
    }, envObj());
    expect(wipePin.status).toBe(403);

    // Admin signs Ketua KKG
    const signKetua = await app.request('/api/sertifikat/kegiatan/9501/sign-ketua', {
      method: 'POST',
      headers: { Cookie: 'session=sess-w1-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Admin Merangkap Ketua' }),
    }, envObj());
    expect(signKetua.status).toBe(200);

    // Same Admin account attempting to also sign Pengawas on the same activity must be blocked (403 SoD)
    const signPengawasSameUser = await app.request('/api/sertifikat/kegiatan/9501/sign-pengawas', {
      method: 'POST',
      headers: { Cookie: 'session=sess-w1-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Drs. Pengawas, M.Pd', pin: '654321' }),
    }, envObj());
    expect(signPengawasSameUser.status).toBe(403);
  });

  it('locks and invalidates magic approval token permanently after 5 wrong PIN attempts', async () => {
    await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess-w1-pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Drs. Pengawas, M.Pd', pin: '654321' }),
    }, envObj());

    const linkRes = await app.request('/api/sertifikat/kegiatan/9501/approval-link', {
      method: 'POST',
      headers: { Cookie: 'session=sess-w1-ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role_type: 'pengawas', expires_hours: 24 }),
    }, envObj());
    expect(linkRes.status).toBe(200);
    const linkJson: any = await linkRes.json();
    const token = new URL(linkJson.data.approval_url).searchParams.get('token')!;

    for (let i = 1; i <= 4; i++) {
      const wrong = await app.request(`/api/sertifikat/approve/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', pin: '000000' }),
      }, envObj());
      expect(wrong.status).toBe(403);
    }

    // 5th wrong PIN locks & invalidates token (429)
    const fifth = await app.request(`/api/sertifikat/approve/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve', pin: '000000' }),
    }, envObj());
    expect(fifth.status).toBe(429);

    // Even with the correct PIN afterwards, token is permanently unusable (410)
    const afterLock = await app.request(`/api/sertifikat/approve/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve', pin: '654321' }),
    }, envObj());
    expect(afterLock.status).toBe(410);
  });

  it('blocks legacy PUT /api/guru/:id/role and rejects unsafe javascript: profile photo URL', async () => {
    const legacyRole = await app.request('/api/guru/953/role', {
      method: 'PUT',
      headers: { Cookie: 'session=sess-w1-admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'admin' }),
    }, envObj());
    expect(legacyRole.status).toBe(403);

    const badPhoto = await app.request('/api/profile/photo', {
      method: 'POST',
      headers: { Cookie: 'session=sess-w1-guru', 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo_url: 'javascript:alert(1)' }),
    }, envObj());
    expect(badPhoto.status).toBe(400);
  });

  it('fails over to next healthy AI provider even when preferredSlug fails and logs token telemetry', async () => {
    const ai = new AIService(ENV_STUB as any);
    (ai as any).providers = [
      { id: 1, name: 'Primary', slug: 'primary-ai', api_type: 'openai_compat', base_url: 'https://a.example.test/v1', model: 'm1', api_key: 'k1', priority: 1, is_active: true, max_tokens: 1024, temperature: 0.7, extra_headers: {}, extra_body: {} },
      { id: 2, name: 'Backup', slug: 'backup-ai', api_type: 'openai_compat', base_url: 'https://b.example.test/v1', model: 'm2', api_key: 'k2', priority: 2, is_active: true, max_tokens: 1024, temperature: 0.7, extra_headers: {}, extra_body: {} },
    ];
    vi.spyOn(ai as any, 'callProvider').mockImplementation(async (provider: any) => {
      if (provider.slug === 'primary-ai') throw new Error('429 rate limited');
      return {
        content: '{"ok":true}',
        provider: 'backup-ai',
        model: 'm2',
        usage: { prompt_tokens: 120, completion_tokens: 80, total_tokens: 200 },
      };
    });

    const parsed = await ai.generateJSON('test prompt', 'primary-ai');
    expect(parsed.ok).toBe(true);
    expect(parsed._ai_meta.provider).toBe('backup-ai');
    expect(parsed._ai_meta.failover_from).toBe('primary-ai');

    const meta = extractAiMetaTelemetry(parsed);
    await recordAIGeneration(db as any, {
      user_id: 953,
      user_nama: 'Guru Biasa',
      sekolah: 'SDN 1 Uji',
      feature_type: 'RPP',
      mata_pelajaran: 'IPAS',
      topik: 'Siklus Air',
      duration_ms: 1450,
      ...meta,
    });

    const row: any = db.sqlite.prepare('SELECT ai_provider, duration_ms, prompt_tokens, completion_tokens, total_tokens, model_name, failover_from FROM ai_generation_logs ORDER BY id DESC LIMIT 1').get();
    expect(row).toEqual({
      ai_provider: 'backup-ai',
      duration_ms: 1450,
      prompt_tokens: 120,
      completion_tokens: 80,
      total_tokens: 200,
      model_name: 'm2',
      failover_from: 'primary-ai',
    });
  });
});
