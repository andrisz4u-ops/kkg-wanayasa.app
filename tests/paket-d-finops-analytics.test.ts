// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import adminRoutes from '../src/routes/admin';
import dashboardRoutes from '../src/routes/dashboard';
import pengawasRoutes from '../src/routes/pengawas';
import sertifikatRoutes from '../src/routes/sertifikat';
import {
  checkSchoolAiQuota,
  formatSchoolDisplayLabel,
  getAiFinopsSummary,
  upsertSchoolAiQuota,
} from '../src/lib/ai-finops';
import { IMAGE_CACHE_PREFIX } from '../src/lib/image-cache';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

const ENV_BASE = {
  ENVIRONMENT: 'development',
  ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CERT_SIGNING_SECRET: 'paket-d-finops-cert-secret-0123456789',
};

const VALID_RGBA_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
  0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54,
  0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01,
  0x0d, 0x0a, 0x2d, 0xb4,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function createListableMemoryR2() {
  const store = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  return {
    store,
    async put(key: string, value: any, opts?: any) {
      let bytes: Uint8Array;
      if (value instanceof Uint8Array) bytes = new Uint8Array(value);
      else if (value instanceof ArrayBuffer) bytes = new Uint8Array(value.slice(0));
      else if (ArrayBuffer.isView(value)) bytes = new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
      else bytes = new TextEncoder().encode(String(value));
      store.set(key, { bytes, contentType: opts?.httpMetadata?.contentType });
      return { key, size: bytes.byteLength } as any;
    },
    async head(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      return { key, size: entry.bytes.byteLength, httpMetadata: { contentType: entry.contentType } } as any;
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      return {
        key,
        size: entry.bytes.byteLength,
        httpMetadata: { contentType: entry.contentType },
        body: entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength),
        async arrayBuffer() {
          return entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength);
        },
      } as any;
    },
    async delete(key: string | string[]) {
      const keys = Array.isArray(key) ? key : [key];
      for (const k of keys) store.delete(k);
    },
    async list(options?: { prefix?: string; limit?: number }) {
      const prefix = options?.prefix || '';
      const limit = options?.limit || 1000;
      const objects: Array<{ key: string; size: number }> = [];
      let truncated = false;
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix)) {
          if (objects.length >= limit) {
            truncated = true;
            break;
          }
          objects.push({ key: k, size: v.bytes.byteLength });
        }
      }
      return { objects, truncated };
    },
  };
}

function formatUtcSqlite(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Returns a UTC SQLite datetime string representing a specific WIB (+07:00) calendar date & time.
 */
function wibToUtcSqlite(year: number, month1To12: number, day: number, hour = 0, minute = 30, second = 0): string {
  const utcMs = Date.UTC(year, month1To12 - 1, day, hour - 7, minute, second);
  return formatUtcSqlite(utcMs);
}

function getNowWibParts(): { year: number; month: number; day: number; ymd: string; ym: string } {
  const wib = new Date(Date.now() + 7 * 3600 * 1000);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() + 1;
  const day = wib.getUTCDate();
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return { year, month, day, ymd: `${year}-${mm}-${dd}`, ym: `${year}-${mm}` };
}

describe('Paket D — Backend FinOps, Accurate Analytics & Pengawas KPI', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let r2: ReturnType<typeof createListableMemoryR2>;
  let app: Hono<any>;

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    r2 = createListableMemoryR2();

    db.sqlite.exec(`
      INSERT INTO sekolah (id, nama, npsn, tipe, kepala_sekolah) VALUES
        (101, 'SDN 1 Wanayasa', '20217001', 'negeri', 'Kepala 1'),
        (102, 'SDN 2 Nangerang', '20217002', 'negeri', 'Kepala 2');

      INSERT INTO users (id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active, created_at) VALUES
        (1, 'Super Admin D', 'super@d.test', 'hash', 'admin', 'admin', 'super_admin', 'SDN 1 Wanayasa', 1, 1, datetime('now')),
        (2, 'Admin Biasa D', 'admin@d.test', 'hash', 'admin', 'admin', 'admin', 'SDN 1 Wanayasa', 1, 1, datetime('now')),
        (3, 'Operator D', 'operator@d.test', 'hash', 'admin', 'operator', 'operator', 'SDN 1 Wanayasa', 1, 1, datetime('now')),
        (4, 'Pengawas Pembina D', 'pengawas@d.test', 'hash', 'user', 'user', 'pengawas', 'Korwil', 1, 1, datetime('now')),
        (5, 'Guru Aktif A', 'gurua@d.test', 'hash', 'user', 'user', 'user', 'SDN 1 Wanayasa', 1, 1, datetime('now')),
        (6, 'Guru Aktif B', 'gurub@d.test', 'hash', 'user', 'user', 'user', 'SDN 2 Nangerang', 1, 1, datetime('now')),
        (7, 'Guru Pending', 'pending@d.test', 'hash', 'user', 'user', 'user', 'SDN 1 Wanayasa', 0, 1, datetime('now')),
        (8, 'Guru Nonaktif', 'inactive@d.test', 'hash', 'user', 'user', 'user', 'SDN 2 Nangerang', 1, 0, datetime('now'));

      INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES
        ('sess-super', 1, datetime('now', '+1 day'), datetime('now', '-45 days')),
        ('sess-admin', 2, datetime('now', '+1 day'), datetime('now', '-45 days')),
        ('sess-op', 3, datetime('now', '+1 day'), datetime('now', '-45 days')),
        ('sess-pgw', 4, datetime('now', '+1 day'), datetime('now', '-45 days')),
        ('sess-gurua', 5, datetime('now', '+1 day'), datetime('now', '-45 days')),
        ('sess-gurub', 6, datetime('now', '+1 day'), datetime('now', '-45 days'));
    `);

    app = new Hono();
    app.route('/api/admin', adminRoutes);
    app.route('/api/dashboard', dashboardRoutes);
    app.route('/api/pengawas', pengawasRoutes);
    app.route('/api/sertifikat', sertifikatRoutes);

    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    db.close();
    vi.restoreAllMocks();
  });

  const req = (
    path: string,
    opts: { method?: string; session?: string; body?: any; storage?: any } = {},
  ) => {
    const headers: Record<string, string> = {};
    if (opts.session) headers.Cookie = `session=${opts.session}`;
    const init: RequestInit = { method: opts.method || 'GET', headers };
    if (opts.body instanceof FormData) {
      init.body = opts.body;
    } else if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return app.request(path, init, {
      ...ENV_BASE,
      DB: db as any,
      STORAGE: opts.storage === undefined ? (r2 as any) : opts.storage,
    } as any);
  };

  describe('1. AI FinOps (monthly_budget_usd, WIB boundaries, truncated flag, case-insensitive schools)', () => {
    it('enforces monthly_budget_usd in checkSchoolAiQuota() with clear message and budget metadata', async () => {
      // Configure generous request & token limits, but tight $1.00 monthly USD budget
      await upsertSchoolAiQuota(db as any, {
        school_key: 'sdn 1 wanayasa',
        school_label: 'SDN 1 Wanayasa',
        daily_request_limit: 500,
        monthly_request_limit: 5000,
        monthly_token_limit: 50_000_000,
        monthly_budget_usd: 1.0,
        is_enabled: true,
      }, 1);

      // Insert usage using gpt-4o ($2.50/1M in, $10.00/1M out): 200k in ($0.50) + 60k out ($0.60) = $1.10 >= $1.00
      db.sqlite.prepare(`
        INSERT INTO ai_generation_logs (
          user_id, user_nama, sekolah, feature_type, ai_provider, model_name,
          prompt_tokens, completion_tokens, total_tokens, created_at
        ) VALUES (5, 'Guru Aktif A', 'sdn 1 wanayasa', 'RPP', 'openai', 'gpt-4o', 200000, 60000, 260000, datetime('now'))
      `).run();

      const blocked = await checkSchoolAiQuota(db as any, {
        id: 5,
        role: 'user',
        sekolah: 'SDN 1 Wanayasa',
      });

      expect(blocked.allowed).toBe(false);
      expect(blocked.reason).toContain('Anggaran biaya bulanan AI');
      expect(blocked.reason).toContain('SDN 1 Wanayasa');
      expect(blocked.budget).toBeDefined();
      expect(blocked.budget?.exceeded).toBe(true);
      expect(blocked.budget?.monthly_budget_usd).toBe(1);
      expect(blocked.budget?.estimated_cost_usd).toBeCloseTo(1.1, 4);
      expect(blocked.budget?.remaining_usd).toBe(0);
      expect(blocked.budget?.utilization_pct).toBeCloseTo(110, 1);
      expect(blocked.usage?.monthly_cost_usd).toBeCloseTo(1.1, 4);
      expect(blocked.usage?.monthly_budget_usd).toBe(1);

      // Raise budget to $2.00 -> now allowed with remaining budget metadata
      await upsertSchoolAiQuota(db as any, {
        school_key: 'sdn 1 wanayasa',
        school_label: 'SDN 1 Wanayasa',
        daily_request_limit: 500,
        monthly_request_limit: 5000,
        monthly_token_limit: 50_000_000,
        monthly_budget_usd: 2.0,
        is_enabled: true,
      }, 1);

      const allowed = await checkSchoolAiQuota(db as any, {
        id: 5,
        role: 'user',
        sekolah: 'SDN 1 Wanayasa',
      });
      expect(allowed.allowed).toBe(true);
      expect(allowed.budget?.exceeded).toBe(false);
      expect(allowed.budget?.remaining_usd).toBeCloseTo(0.9, 4);
    });

    it('uses WIB (+7 hours) month boundary consistently in checkSchoolAiQuota()', async () => {
      const { year, month } = getNowWibParts();
      // Previous month 23:30 WIB (16:30 UTC of last day of prev month) -> MUST NOT count in current WIB month
      const prevMonthLastDayUtc = formatUtcSqlite(Date.UTC(year, month - 1, 1, 0, 0, 0) - 7 * 3600 * 1000 - 30 * 60 * 1000);
      // Current month 00:30 WIB (17:30 UTC of last day of prev month) -> MUST count in current WIB month
      const currMonthFirstWibUtc = formatUtcSqlite(Date.UTC(year, month - 1, 1, 0, 0, 0) - 7 * 3600 * 1000 + 30 * 60 * 1000);

      await upsertSchoolAiQuota(db as any, {
        school_key: 'sdn 2 nangerang',
        school_label: 'SDN 2 Nangerang',
        daily_request_limit: 100,
        monthly_request_limit: 100,
        monthly_token_limit: 50_000_000,
        monthly_budget_usd: 1.0,
        is_enabled: true,
      }, 1);

      // Put $5.00 in previous WIB month (should be ignored) and $0.25 in current WIB month (00:30 WIB on day 1)
      db.sqlite.prepare(`
        INSERT INTO ai_generation_logs (
          user_id, user_nama, sekolah, feature_type, ai_provider, model_name,
          prompt_tokens, completion_tokens, total_tokens, created_at
        ) VALUES
          (6, 'Guru Aktif B', 'SDN 2 Nangerang', 'RPP', 'openai', 'gpt-4o', 0, 500000, 500000, ?),
          (6, 'Guru Aktif B', 'SDN 2 Nangerang', 'RPP', 'openai', 'gpt-4o', 100000, 0, 100000, ?)
      `).run(prevMonthLastDayUtc, currMonthFirstWibUtc);

      const res = await checkSchoolAiQuota(db as any, { id: 6, role: 'user', sekolah: 'SDN 2 Nangerang' });
      expect(res.allowed).toBe(true);
      expect(res.usage?.monthly_requests).toBe(1);
      expect(res.usage?.monthly_cost_usd).toBeCloseTo(0.25, 4);
    });

    it('sets truncated flag at LIMIT and merges school names case-insensitively with clean display labels', async () => {
      expect(formatSchoolDisplayLabel('  sdn   3   pasirmunjul  ')).toBe('SDN 3 Pasirmunjul');
      expect(formatSchoolDisplayLabel('SDN 1 Wanayasa')).toBe('SDN 1 Wanayasa');

      db.sqlite.prepare(`
        INSERT INTO ai_generation_logs (
          user_id, user_nama, sekolah, feature_type, ai_provider, model_name,
          prompt_tokens, completion_tokens, total_tokens, created_at
        ) VALUES
          (5, 'Guru A', 'sdn 1 wanayasa', 'RPP', 'deepseek', 'deepseek-chat', 1000, 1000, 2000, datetime('now', '-3 minutes')),
          (5, 'Guru A', '  SDN 1 WANAYASA  ', 'ASESMEN', 'deepseek', 'deepseek-chat', 1000, 2000, 3000, datetime('now', '-2 minutes')),
          (6, 'Guru B', 'sdn 9 harapan baru', 'SLIDE', 'gemini', 'gemini-2.5-flash', 2000, 2000, 4000, datetime('now', '-1 minutes'))
      `).run();

      const full = await getAiFinopsSummary(db as any, 30, 5000);
      expect(full.truncated).toBe(false);
      expect(full.timezone).toBe('WIB');
      expect(full.by_school).toHaveLength(2);

      const sdn1 = full.by_school.find((s) => s.school_key === 'sdn 1 wanayasa');
      expect(sdn1).toBeDefined();
      expect(sdn1?.sekolah).toBe('SDN 1 Wanayasa'); // Canonical from sekolah table
      expect(sdn1?.requests).toBe(2);
      expect(sdn1?.total_tokens).toBe(5000);

      const sdn9 = full.by_school.find((s) => s.school_key === 'sdn 9 harapan baru');
      expect(sdn9?.sekolah).toBe('SDN 9 Harapan Baru'); // Clean Title Case + SDN acronym

      // Trigger LIMIT truncation cleanly with maxRows = 2 (DB has 3 rows)
      const capped = await getAiFinopsSummary(db as any, 30, 2);
      expect(capped.truncated).toBe(true);
      expect(capped.row_limit).toBe(2);
      expect(capped.totals.requests).toBe(2);
    });
  });

  describe('2. Dashboard Routes (/ai-usage, /health, /members, /trends, /summary, /activity)', () => {
    it('reads actual ai_generation_logs aggregations in /api/dashboard/ai-usage (deduping multi-bab sections)', async () => {
      db.sqlite.exec(`
        INSERT INTO surat_undangan (user_id, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, tempat_kegiatan, agenda)
        VALUES (2, 'Rapat Dinas', '2026-12-20', '09:00', 'Aula', 'Koordinasi');

        INSERT INTO ai_generation_logs (user_id, user_nama, sekolah, feature_type, mata_pelajaran, ai_provider, total_tokens, created_at) VALUES
          (5, 'Guru Aktif A', 'SDN 1 Wanayasa', 'RPP', 'IPAS', 'deepseek', 3500, datetime('now')),
          (5, 'Guru Aktif A', 'SDN 1 Wanayasa', 'ASESMEN', 'Matematika', 'gemini', 4200, datetime('now')),
          (6, 'Guru Aktif B', 'SDN 2 Nangerang', 'PROGRAM_SEKOLAH_SECTION', 'literasi_bab1', 'deepseek', 2000, datetime('now')),
          (6, 'Guru Aktif B', 'SDN 2 Nangerang', 'PROGRAM_SEKOLAH_SECTION', 'literasi_bab2', 'deepseek', 1800, datetime('now'));
      `);

      const res = await req('/api/dashboard/ai-usage', { session: 'sess-admin' });
      expect(res.status).toBe(200);
      const data = ((await res.json()) as any).data;

      // 3 real AI generations (bab2 deduplicated), NOT surat+proker (=1)
      expect(data.totalGenerated).toBe(3);
      expect(data.todayGenerated).toBe(3);
      expect(data.monthGenerated).toBe(3);
      expect(data.totalTokens).toBe(9700);
      expect(data.byFeature.length).toBe(3);
      expect(data.byProvider.find((p: any) => p.ai_provider === 'deepseek')?.count).toBe(2);
      expect(data.recentUsage[0]).toMatchObject({ date: getNowWibParts().ymd, count: 3, total_tokens: 9700 });
    });

    it('checks active configured ai_providers and accurate version 2.1.0 in /api/dashboard/health', async () => {
      // Ensure no legacy mistral_api_key exists and start with no active configured provider
      db.sqlite.exec(`DELETE FROM settings WHERE key = 'mistral_api_key'; DELETE FROM ai_providers;`);

      const emptyRes = await req('/api/dashboard/health', { session: 'sess-admin' });
      expect(emptyRes.status).toBe(200);
      const emptyData = ((await emptyRes.json()) as any).data;
      expect(emptyData.version).toBe('2.1.0');
      expect(emptyData.services.ai.status).toBe('not_configured');
      expect(emptyData.services.ai.hasApiKey).toBe(false);
      expect(emptyData.services.ai.configuredProviders).toBe(0);

      // Add an active configured provider in ai_providers (still without mistral_api_key in settings!)
      db.sqlite.exec(`
        INSERT INTO ai_providers (name, slug, api_type, base_url, model, api_key, priority, is_active, capability) VALUES
          ('DeepSeek Active', 'deepseek-active', 'openai_compat', 'https://api.deepseek.com/v1', 'deepseek-chat', 'enc:test', 1, 1, 'text'),
          ('ModelScope Image', 'ms-img', 'openai_compat', 'https://api-inference.modelscope.ai/v1', 'Z-Image', 'enc:img', 2, 1, 'image'),
          ('Disabled Provider', 'disabled-p', 'openai_compat', 'https://disabled.invalid/v1', 'm', 'enc:x', 3, 0, 'text');
      `);

      const okRes = await req('/api/dashboard/health', { session: 'sess-admin' });
      expect(okRes.status).toBe(200);
      const okData = ((await okRes.json()) as any).data;
      expect(okData.version).toBe('2.1.0');
      expect(okData.services.database.status).toBe('up');
      expect(typeof okData.services.database.latency).toBe('number');
      expect(okData.services.ai).toMatchObject({
        status: 'configured',
        hasApiKey: true,
        activeProviders: 2,
        configuredProviders: 2,
        textProviders: 1,
        imageProviders: 1,
      });
    });

    it('includes super_admin, excludes pending/inactive users, and calculates real activeThisMonth in /api/dashboard/members', async () => {
      // Seed real activity this month for 3 distinct approved active users:
      // user 5 via ai_generation_logs, user 6 via audit_logs, user 1 (super_admin) via last_login_at
      // Plus pending user 7 and inactive user 8 via audit_logs (must NOT be counted!)
      db.sqlite.exec(`
        UPDATE users SET last_login_at = datetime('now') WHERE id = 1;
        INSERT INTO ai_generation_logs (user_id, user_nama, sekolah, feature_type, created_at)
        VALUES (5, 'Guru Aktif A', 'SDN 1 Wanayasa', 'RPP', datetime('now'));
        INSERT INTO audit_logs (user_id, action, created_at) VALUES
          (6, 'MATERI_UPLOAD', datetime('now')),
          (7, 'USER_REGISTER', datetime('now')),
          (8, 'USER_LOGIN', datetime('now'));
      `);

      const res = await req('/api/dashboard/members', { session: 'sess-super' });
      expect(res.status).toBe(200);
      const data = ((await res.json()) as any).data;

      // 6 approved & active users (ids 1..6), excluding 7 (pending) and 8 (inactive)
      expect(data.total).toBe(6);
      // super_admin (1) + admin (2) = 2 (operator 3 is excluded)
      expect(data.admins).toBe(2);
      // Actual active this WIB month = users 1, 5, 6 (3 users; NOT hardcoded 0, and NOT counting 7 or 8)
      expect(data.activeThisMonth).toBe(3);
      expect(data.newThisMonth).toBe(6);

      // bySchool must also exclude pending (7) and inactive (8)
      const sdn1 = data.bySchool.find((s: any) => s.sekolah === 'SDN 1 Wanayasa');
      const sdn2 = data.bySchool.find((s: any) => s.sekolah === 'SDN 2 Nangerang');
      expect(sdn1?.count).toBe(4); // ids 1, 2, 3, 5
      expect(sdn2?.count).toBe(1); // id 6 only (id 8 inactive excluded)
    });

    it('standardizes /api/dashboard/trends and /api/dashboard/summary to WIB (+7 hours)', async () => {
      const { year, month, day } = getNowWibParts();
      // 00:30 WIB today = previous UTC day 17:30 UTC!
      const earlyTodayWibAsUtc = wibToUtcSqlite(year, month, day, 0, 30, 0);

      db.sqlite.prepare(`
        INSERT INTO kegiatan (id, nama_kegiatan, tanggal, tempat, created_at)
        VALUES (301, 'Kegiatan WIB', ?, 'Aula', ?)
      `).run(getNowWibParts().ymd, earlyTodayWibAsUtc);

      db.sqlite.prepare(`
        INSERT INTO absensi (kegiatan_id, user_id, status, waktu_checkin)
        VALUES (301, 5, 'hadir', ?)
      `).run(earlyTodayWibAsUtc);

      db.sqlite.prepare(`
        INSERT INTO audit_logs (user_id, action, created_at)
        VALUES (5, 'ABSENSI_CHECKIN', ?)
      `).run(earlyTodayWibAsUtc);

      const summaryRes = await req('/api/dashboard/summary', { session: 'sess-admin' });
      expect(summaryRes.status).toBe(200);
      const summary = ((await summaryRes.json()) as any).data;
      expect(summary.timezone).toBe('WIB');
      expect(summary.totals.users).toBe(6); // Excludes pending & inactive
      expect(summary.today.absensi).toBe(1);
      expect(summary.today.auditLogs).toBe(1);

      const trendsRes = await req('/api/dashboard/trends?period=monthly', { session: 'sess-admin' });
      expect(trendsRes.status).toBe(200);
      const trends = ((await trendsRes.json()) as any).data;
      expect(trends.timezone).toBe('WIB');
      expect(trends.absensi.find((x: any) => x.period === getNowWibParts().ym)?.count).toBe(1);
      expect(trends.kegiatan.find((x: any) => x.period === getNowWibParts().ym)?.count).toBe(1);
    });

    it('prevents /api/dashboard/activity from leaking admin/operator surat_undangan to regular user role', async () => {
      db.sqlite.exec(`
        INSERT INTO surat_undangan (id, user_id, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, tempat_kegiatan, agenda, created_at) VALUES
          (401, 2, 'Surat Rahasia Admin', '2026-12-20', '08:00', 'Ruang Admin', 'Internal Admin', datetime('now')),
          (402, 3, 'Surat Operator Gugus', '2026-12-20', '09:00', 'Sekretariat', 'Internal Operator', datetime('now')),
          (403, 5, 'Surat Milik Guru A', '2026-12-20', '10:00', 'SDN 1', 'Undangan Wali Murid', datetime('now')),
          (404, 6, 'Surat Milik Guru B', '2026-12-20', '11:00', 'SDN 2', 'Undangan Guru B', datetime('now'));
      `);

      // Regular teacher (Guru A, id=5): must NOT see admin (401), operator (402), or Guru B (404) surat!
      const guruRes = await req('/api/dashboard/activity?limit=20', { session: 'sess-gurua' });
      expect(guruRes.status).toBe(200);
      const guruItems: any[] = ((await guruRes.json()) as any).data;
      const guruSurat = guruItems.filter((item) => item.type === 'surat');
      expect(guruSurat.map((s) => s.id)).toEqual([403]);
      expect(JSON.stringify(guruItems)).not.toContain('Surat Rahasia Admin');
      expect(JSON.stringify(guruItems)).not.toContain('Surat Operator Gugus');
      expect(JSON.stringify(guruItems)).not.toContain('Surat Milik Guru B');

      // Admin sees all surat_undangan items
      const adminRes = await req('/api/dashboard/activity?limit=20', { session: 'sess-admin' });
      expect(adminRes.status).toBe(200);
      const adminSurat = ((await adminRes.json()) as any).data.filter((item: any) => item.type === 'surat');
      expect(adminSurat.length).toBe(4);
    });
  });

  describe('3. Admin Dashboard KPIs, Settings API Key Reset, FinOps & R2 Image Cache Purge', () => {
    it('computes accurate total_guru (approved+active), active_users_today (all WIB activities), and real error_logs_24h', async () => {
      const { year, month, day } = getNowWibParts();
      const todayWibEarlyUtc = wibToUtcSqlite(year, month, day, 0, 20, 0);

      // Activities today WIB (NONE of these is USER_LOGIN!):
      // - User 5 generated AI today WIB (with failover_from -> counts as 1 AI error in 24h)
      // - User 6 posted forum / audit action today WIB
      // - User 7 (pending) & User 8 (inactive) logged in -> MUST NOT count in active_users_today or total_guru
      // Real 24h errors:
      // 1. audit_logs action 'AI_ERROR_TIMEOUT' (recent)
      // 2. ai_generation_logs with failover_from='deepseek' (recent)
      // 3. ai_generation_jobs with state='failed' (recent)
      // Old >24h audit error -> MUST NOT count!
      db.sqlite.prepare(`
        INSERT INTO ai_generation_logs (user_id, user_nama, sekolah, feature_type, ai_provider, failover_from, created_at)
        VALUES (5, 'Guru Aktif A', 'SDN 1 Wanayasa', 'RPP', 'gemini', 'deepseek', ?)
      `).run(todayWibEarlyUtc);

      db.sqlite.prepare(`
        INSERT INTO audit_logs (user_id, action, created_at) VALUES
          (6, 'FORUM_THREAD_CREATE', ?),
          (7, 'USER_LOGIN', ?),
          (8, 'USER_LOGIN', ?),
          (2, 'AI_ERROR_TIMEOUT', datetime('now', '-2 hours')),
          (2, 'OLD_ERROR_EVENT', datetime('now', '-48 hours'))
      `).run(todayWibEarlyUtc, todayWibEarlyUtc, todayWibEarlyUtc);

      db.sqlite.prepare(`
        INSERT INTO ai_generation_jobs (user_id, job_id, operation, request_hash, state, lease_until, expires_at, created_at)
        VALUES (5, 'job-fail-1', 'rpp', 'hash1', 'failed', 0, 9999999999, datetime('now', '-1 hours'))
      `).run();

      const res = await req('/api/admin/dashboard?period=30', { session: 'sess-admin' });
      expect(res.status).toBe(200);
      const data = ((await res.json()) as any).data;

      // Only approved & active users (ids 1..6)
      expect(data.total_guru).toBe(6);
      // Active today WIB: user 5 (ai_generation_logs), user 6 (audit_logs), user 2 (audit_logs) -> 3 distinct active approved users
      expect(data.analytics.active_users_today).toBe(3);
      // Real 24h errors: 1 audit error + 1 AI failover + 1 failed AI job = 3
      expect(data.analytics.error_logs_24h).toBe(3);
      expect(data.analytics.error_breakdown_24h).toEqual({
        audit_errors: 1,
        ai_failovers: 1,
        ai_failed_jobs: 1,
      });
      expect(data.analytics.timezone).toBe('WIB');
    });

    it('allows clearing optional legacy API key via PUT /api/admin/settings without overwriting other settings', async () => {
      db.sqlite.exec(`INSERT OR REPLACE INTO settings (key, value) VALUES ('nama_kkg', 'KKG Gugus 3');`);

      // Store encrypted vultr_api_key
      expect((await req('/api/admin/settings', {
        method: 'PUT',
        session: 'sess-admin',
        body: { vultr_api_key: 'vultr-live-key-12345' },
      })).status).toBe(200);

      // Masked submission preserves stored key
      expect((await req('/api/admin/settings', {
        method: 'PUT',
        session: 'sess-admin',
        body: { vultr_api_key: 'vult****2345' },
      })).status).toBe(200);
      const afterMasked: any = db.sqlite.prepare("SELECT value FROM settings WHERE key='vultr_api_key'").get();
      expect(afterMasked.value).toBeTruthy();

      // Explicit empty string clears vultr_api_key without touching nama_kkg
      expect((await req('/api/admin/settings', {
        method: 'PUT',
        session: 'sess-admin',
        body: { vultr_api_key: '' },
      })).status).toBe(200);
      const afterClear: any = db.sqlite.prepare("SELECT value FROM settings WHERE key='vultr_api_key'").get();
      const namaKkg: any = db.sqlite.prepare("SELECT value FROM settings WHERE key='nama_kkg'").get();
      expect(afterClear.value).toBe('');
      expect(namaKkg.value).toBe('KKG Gugus 3');
    });

    it('exposes by_provider, by_school, truncated, pending_r2_gc and executes atomic-audited image-cache purge & quota upsert', async () => {
      db.sqlite.exec(`
        INSERT INTO ai_generation_logs (user_id, user_nama, sekolah, feature_type, ai_provider, model_name, prompt_tokens, completion_tokens, total_tokens, created_at) VALUES
          (5, 'Guru A', 'sdn 1 wanayasa', 'RPP', 'deepseek', 'deepseek-chat', 1000, 1000, 2000, datetime('now')),
          (5, 'Guru A', 'SDN 1 Wanayasa', 'SLIDE', 'gemini', 'gemini-2.5-flash', 500, 500, 1000, datetime('now'));
        INSERT INTO r2_gc_queue (storage_key) VALUES ('private/assessment-assets/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png');
      `);

      // Seed 1 expired + 1 fresh R2 image cache object
      const expiredRecord = JSON.stringify({ version: 1, expiresAt: '2020-01-01T00:00:00.000Z', url: 'data:image/png;base64,AA==' });
      const freshRecord = JSON.stringify({ version: 1, expiresAt: '2099-01-01T00:00:00.000Z', url: 'data:image/png;base64,BB==' });
      await r2.put(`${IMAGE_CACHE_PREFIX}ipa/expired.json`, expiredRecord, { httpMetadata: { contentType: 'application/json' } });
      await r2.put(`${IMAGE_CACHE_PREFIX}ipa/fresh.json`, freshRecord, { httpMetadata: { contentType: 'application/json' } });

      // GET /api/admin/ai/finops
      const finopsRes = await req('/api/admin/ai/finops?days=30', { session: 'sess-admin' });
      expect(finopsRes.status).toBe(200);
      const finops = ((await finopsRes.json()) as any).data;
      expect(finops.truncated).toBe(false);
      expect(finops.by_provider).toHaveLength(2);
      expect(finops.by_school).toHaveLength(1);
      expect(finops.by_school[0].sekolah).toBe('SDN 1 Wanayasa');

      // GET /api/admin/storage/summary
      const storageRes = await req('/api/admin/storage/summary', { session: 'sess-admin' });
      expect(storageRes.status).toBe(200);
      const storage = ((await storageRes.json()) as any).data;
      expect(storage.pending_r2_gc).toBe(1);
      expect(storage.image_cache).toMatchObject({ objects: 2, truncated: false });

      // POST /api/admin/storage/image-cache/purge (expired only by default)
      const purgeExpRes = await req('/api/admin/storage/image-cache/purge', {
        method: 'POST',
        session: 'sess-admin',
        body: {},
      });
      expect(purgeExpRes.status).toBe(200);
      const purgeExp = ((await purgeExpRes.json()) as any).data;
      expect(purgeExp).toMatchObject({ scanned: 2, deleted: 1, only_expired: true });
      expect(r2.store.size).toBe(1);

      // Verify audit log recorded
      const auditPurge: any = db.sqlite.prepare("SELECT action, entity_type, details FROM audit_logs WHERE entity_type = 'r2_image_cache' ORDER BY id DESC LIMIT 1").get();
      expect(auditPurge?.action).toBe('ADMIN_ACTION');
      expect(auditPurge?.details).toContain('PURGE_IMAGE_CACHE');

      // POST /api/admin/storage/image-cache/purge with { all: true } purges remaining fresh entry
      const purgeAllRes = await req('/api/admin/storage/image-cache/purge', {
        method: 'POST',
        session: 'sess-admin',
        body: { all: true },
      });
      expect(purgeAllRes.status).toBe(200);
      expect(((await purgeAllRes.json()) as any).data).toMatchObject({ scanned: 1, deleted: 1, only_expired: false });
      expect(r2.store.size).toBe(0);

      // Atomic audit failure check: failing audit_logs INSERT rolls back PUT /ai/quotas AND fails POST /storage/image-cache/purge with 500
      db.sqlite.exec("CREATE TRIGGER abort_audit_d BEFORE INSERT ON audit_logs BEGIN SELECT RAISE(ABORT, 'audit down'); END;");

      const failedQuotaRes = await req('/api/admin/ai/quotas', {
        method: 'PUT',
        session: 'sess-admin',
        body: { school_key: 'sdn rollback', school_label: 'SDN Rollback', daily_request_limit: 5, is_enabled: true },
      });
      expect(failedQuotaRes.status).toBe(500);
      expect(db.sqlite.prepare("SELECT school_key FROM ai_school_quotas WHERE school_key = 'sdn rollback'").get()).toBeUndefined();

      const failedPurgeRes = await req('/api/admin/storage/image-cache/purge', {
        method: 'POST',
        session: 'sess-admin',
        body: { all: true },
      });
      expect(failedPurgeRes.status).toBe(500);
    });
  });

  describe('4. Pengawas Overview Full KPIs (>50 activities) & TTD/PIN Endpoint Contract', () => {
    it('separates full-table KPI aggregation from LIMIT 50 activities list so KPIs never truncate at 50', async () => {
      // Seed 60 kegiatan rows:
      // - Rows 1..5 (oldest, outside LIMIT 50 window!): awaiting pengawas signature (menunggu_ttd_pengawas)
      // - Rows 6..10 (oldest, outside LIMIT 50 window!): fully signed (disetujui)
      // - Rows 11..55 (45 rows): waiting ketua signature (draft)
      // - Rows 56..58 (3 rows, inside LIMIT 50): awaiting pengawas signature
      // - Rows 59..60 (2 rows, inside LIMIT 50): rejected (ditolak)
      const insertStmt = db.sqlite.prepare(`
        INSERT INTO kegiatan (id, nama_kegiatan, tanggal, tempat, alokasi_jp, approval_status, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at)
        VALUES (?, ?, ?, 'Aula KKG', 4, ?, ?, ?, ?, ?)
      `);

      for (let i = 1; i <= 60; i++) {
        const dayOffset = String(i).padStart(2, '0');
        const dateStr = i <= 30 ? `2026-10-${dayOffset}` : `2026-11-${String(i - 30).padStart(2, '0')}`;
        if (i <= 5 || (i >= 56 && i <= 58)) {
          insertStmt.run(1000 + i, `Kegiatan Pending Pengawas ${i}`, dateStr, 'menunggu_ttd_pengawas', 'Ketua KKG', '2026-11-01 08:00:00', null, null);
        } else if (i >= 6 && i <= 10) {
          insertStmt.run(1000 + i, `Kegiatan Disetujui ${i}`, dateStr, 'disetujui', 'Ketua KKG', '2026-11-01 08:00:00', 'Pengawas SD', '2026-11-01 09:00:00');
        } else if (i >= 59) {
          insertStmt.run(1000 + i, `Kegiatan Ditolak ${i}`, dateStr, 'ditolak', 'Ketua KKG', '2026-11-01 08:00:00', null, null);
        } else {
          insertStmt.run(1000 + i, `Kegiatan Draft ${i}`, dateStr, 'draft', null, null, null, null);
        }
      }

      const res = await req('/api/pengawas/overview', { session: 'sess-pgw' });
      expect(res.status).toBe(200);
      const data = ((await res.json()) as any).data;

      // Paginated list capped at 50
      expect(data.activities).toHaveLength(50);
      expect(data.activities_pagination).toEqual({
        limit: 50,
        offset: 0,
        returned: 50,
        total: 60,
        has_more: true,
      });

      // Full KPI summary MUST NOT be truncated at 50!
      expect(data.summary.total_kegiatan).toBe(60);
      expect(data.summary.menunggu_ttd_pengawas).toBe(8); // 5 older + 3 newer
      expect(data.summary.disetujui_count).toBe(5);       // all 5 older rows beyond LIMIT 50!
      expect(data.summary.menunggu_ttd_ketua).toBe(45);
      expect(data.summary.ditolak_count).toBe(2);
      expect(data.summary.total_guru).toBe(6);            // approved + active only

      // Second page via offset=50 returns remaining 10 rows
      const page2Res = await req('/api/pengawas/overview?limit=50&offset=50', { session: 'sess-pgw' });
      expect(page2Res.status).toBe(200);
      const page2 = ((await page2Res.json()) as any).data;
      expect(page2.activities).toHaveLength(10);
      expect(page2.activities_pagination).toMatchObject({ limit: 50, offset: 50, returned: 10, total: 60, has_more: false });
    });

    it('verifies complete TTD & PIN Pengawas self-service contract (upload, preview PNG, delete TTD, set & clear_pin) with SoD', async () => {
      // 1. Upload PNG TTD as Pengawas
      const fd = new FormData();
      fd.append('kind', 'signature');
      fd.append('file', new File([VALID_RGBA_PNG], 'ttd-pengawas.png', { type: 'image/png' }));

      const uploadRes = await req('/api/sertifikat/signers/pengawas/asset', {
        method: 'POST',
        session: 'sess-pgw',
        body: fd,
      });
      expect(uploadRes.status).toBe(200);
      const uploadJson = ((await uploadRes.json()) as any).data;
      expect(uploadJson.has_signature).toBe(true);
      expect(uploadJson.preview_url).toBe('/api/sertifikat/signers/pengawas/preview/signature');

      // Overview reflects signature_preview_url
      const ov = ((await (await req('/api/pengawas/overview', { session: 'sess-pgw' })).json()) as any).data;
      expect(ov.pengawas_signer_ready.has_signature).toBe(true);
      expect(ov.pengawas_signer_ready.signature_preview_url).toBe('/api/sertifikat/signers/pengawas/preview/signature');

      // 2. Preview PNG returns image/png binary
      const previewRes = await req('/api/sertifikat/signers/pengawas/preview/signature', { session: 'sess-pgw' });
      expect(previewRes.status).toBe(200);
      expect(previewRes.headers.get('Content-Type')).toBe('image/png');
      expect(new Uint8Array(await previewRes.arrayBuffer())).toEqual(VALID_RGBA_PNG);

      // 3. Set PIN & then clear_pin standalone as Pengawas (Admin rejected by SoD)
      expect((await req('/api/sertifikat/signers/pengawas', {
        method: 'PUT',
        session: 'sess-pgw',
        body: { nama_gelar: 'Drs. Pengawas D, M.Pd.', pin: '123456' },
      })).status).toBe(200);

      // Admin cannot clear Pengawas PIN (SoD)
      expect((await req('/api/sertifikat/signers/pengawas', {
        method: 'PUT',
        session: 'sess-admin',
        body: { clear_pin: true },
      })).status).toBe(403);

      // Pengawas clears own PIN with standalone { clear_pin: true }
      const clearPinRes = await req('/api/sertifikat/signers/pengawas', {
        method: 'PUT',
        session: 'sess-pgw',
        body: { clear_pin: true },
      });
      expect(clearPinRes.status).toBe(200);
      expect(((await clearPinRes.json()) as any).data.has_pin).toBe(false);

      // 4. Delete TTD as Pengawas (Admin rejected by SoD)
      expect((await req('/api/sertifikat/signers/pengawas/asset/signature', {
        method: 'DELETE',
        session: 'sess-admin',
      })).status).toBe(403);

      const delRes = await req('/api/sertifikat/signers/pengawas/asset/signature', {
        method: 'DELETE',
        session: 'sess-pgw',
      });
      expect(delRes.status).toBe(200);
      expect(((await delRes.json()) as any).data.deleted).toBe(true);

      // Preview now 404
      expect((await req('/api/sertifikat/signers/pengawas/preview/signature', { session: 'sess-pgw' })).status).toBe(404);
    });
  });
});
