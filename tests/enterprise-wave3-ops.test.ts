// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Hono } from 'hono';
import app from '../src/index';
import filesRoutes from '../src/routes/files';
import { UnsplashService } from '../src/services/unsplash';
import {
  buildSemanticImageCacheKey,
  getImageCacheSummary,
  normalizeSemanticImageQuery,
  normalizeSubjectBucket,
  purgeImageCache,
} from '../src/lib/image-cache';
import {
  cleanPromptDebris,
  buildAssessmentPrompt,
  healUnselectedVisualQuestion,
} from '../src/routes/kisi';
import { SqliteD1 } from './helpers/sqlite-d1';

function createMigratedDb(): SqliteD1 {
  const db = new SqliteD1();
  const dir = join(process.cwd(), 'migrations');
  const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    db.sqlite.exec(readFileSync(join(dir, file), 'utf8'));
  }
  return db;
}

function makeTestPngBytes(totalLength = 140): Uint8Array {
  const bytes = new Uint8Array(totalLength);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 0);
  return bytes;
}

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
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix)) {
          objects.push({ key: k, size: v.bytes.byteLength });
          if (objects.length >= limit) break;
        }
      }
      return { objects, truncated: false };
    },
  };
}

describe('Wave 3 Point 4 — R2 Semantic Image Cache, Decomposition & Observability', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes semantic image queries, serves R2 cache hits with zero provider fetches, honors excludeUrls & TTL, and blocks public /api/files access', async () => {
    expect(normalizeSubjectBucket('IPAS (Ilmu Pengetahuan Alam)')).toBe('ipa');
    expect(normalizeSubjectBucket('Matematika SD')).toBe('matematika');
    expect(normalizeSemanticImageQuery('Perhatikan gambar siklus air hujan berikut!')).toBe('air hujan siklus');

    const k1 = await buildSemanticImageCacheKey('Perhatikan gambar siklus air hujan berikut!', 'IPAS');
    const k2 = await buildSemanticImageCacheKey('Hujan siklus air', 'IPA');
    expect(k1?.key).toBeTruthy();
    expect(k1?.key).toBe(k2?.key);
    expect(k1?.key).toMatch(/^private\/image-cache\/v1\/ipa\/[0-9a-f]{32}\.json$/);

    const db = createMigratedDb();
    const r2 = createListableMemoryR2();
    try {
      db.sqlite.prepare(`
        INSERT INTO ai_providers (name, slug, api_type, base_url, model, api_key, priority, is_active, capability)
        VALUES ('ModelScope Gratis', 'modelscope-image', 'openai_compat', 'https://api-inference.modelscope.ai/v1', 'Tongyi-MAI/Z-Image-Turbo', 'ms-test-key', 1, 1, 'image')
      `).run();

      const pngBytes = makeTestPngBytes(144);
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url === 'https://api-inference.modelscope.ai/v1/images/generations') {
          return new Response(JSON.stringify({ output_images: ['https://muse-ai.oss-cn-hangzhou.aliyuncs.com/demo/rain.png'] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url === 'https://muse-ai.oss-cn-hangzhou.aliyuncs.com/demo/rain.png') {
          return new Response(Buffer.from(pngBytes), {
            status: 200,
            headers: { 'Content-Type': 'image/png', 'Content-Length': String(pngBytes.byteLength) },
          });
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });

      const service = new UnsplashService({ DB: db, STORAGE: r2 as any }, db);

      // 1st call: cache miss -> calls ModelScope (2 fetches: generate + image download) & populates R2 cache
      const first = await service.searchImage('Perhatikan gambar siklus air hujan', 'Siklus Air', 'IPAS');
      expect(first).not.toBeNull();
      expect(first?.provider).toBe('scope');
      expect(first?.cached).toBeUndefined();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(r2.store.size).toBe(1);

      // Public /api/files/* MUST block private/image-cache/*
      const filesApp = new Hono().route('/api/files', filesRoutes as any);
      const cachedKey = Array.from(r2.store.keys())[0];
      const publicAttempt = await filesApp.request(`/api/files/${cachedKey}`, {}, { DB: db, STORAGE: r2 } as any);
      expect(publicAttempt.status).toBe(404);

      // 2nd call with reordered query & equivalent subject -> R2 semantic cache HIT with ZERO additional fetches
      const second = await service.searchImage('Hujan siklus air', 'Hujan', 'IPA');
      expect(second).not.toBeNull();
      expect(second?.cached).toBe(true);
      expect(second?.provider).toBe('scope');
      expect(second?.url).toBe(first?.url);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Summary & purge expired (not expired yet -> 0 deleted)
      const summary = await getImageCacheSummary(r2 as any);
      expect(summary.objects).toBe(1);
      expect(summary.bytes).toBeGreaterThan(100);
      const purgeNone = await purgeImageCache(r2 as any, { onlyExpired: true });
      expect(purgeNone.deleted).toBe(0);

      // Mark entry as expired -> purgeExpired cleans it cleanly
      const rawEntry = JSON.parse(new TextDecoder().decode(r2.store.get(cachedKey)!.bytes));
      rawEntry.expiresAt = '2020-01-01T00:00:00.000Z';
      r2.store.set(cachedKey, { bytes: new TextEncoder().encode(JSON.stringify(rawEntry)), contentType: 'application/json' });
      const purgeExpired = await purgeImageCache(r2 as any, { onlyExpired: true });
      expect(purgeExpired.deleted).toBe(1);
      expect(r2.store.size).toBe(0);
    } finally {
      db.close();
    }
  });

  it('propagates sanitized X-Request-Id, serves deep healthcheck with DB + R2 + image cache, removes /api/init-db, and preserves decomposed admin & kisi routes', async () => {
    const db = createMigratedDb();
    const r2 = createListableMemoryR2();
    try {
      const env = {
        DB: db as any,
        STORAGE: r2 as any,
        ENVIRONMENT: 'development',
        ENCRYPTION_KEY: 'fixture-encryption-key-for-wave3-tests',
        CF_PAGES_COMMIT_SHA: '0b0659a123456789',
      };

      // 1. Public /api/health echoes valid X-Request-Id and returns latency + storage_bound
      const healthRes = await app.request('https://example.test/api/health', {
        headers: { 'X-Request-Id': 'client_trace_123456' },
      }, env as any);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('X-Request-Id')).toBe('client_trace_123456');
      const healthJson: any = await healthRes.json();
      expect(healthJson.data.database).toBe(true);
      expect(healthJson.data.storage_bound).toBe(true);
      expect(healthJson.data.build_sha).toBe('0b0659a12345');
      expect(healthJson.data.request_id).toBe('client_trace_123456');

      // Unsafe X-Request-Id is replaced by a generated ID
      const unsafeReqIdRes = await app.request('https://example.test/api/health', {
        headers: { 'X-Request-Id': '../bad header\r\n' },
      }, env as any);
      expect(unsafeReqIdRes.headers.get('X-Request-Id')).toMatch(/^req_/);

      // 2. Removed legacy /api/init-db returns 404 even in development mode
      const initDbRes = await app.request('https://example.test/api/init-db', { method: 'POST' }, env as any);
      expect(initDbRes.status).toBe(404);

      // 3. Detailed healthcheck + decomposed admin sub-routers work with authenticated admin session
      db.sqlite.prepare("INSERT INTO users (id, nama, email, password_hash, role, role_label, role_extended, is_approved, is_active) VALUES (99, 'Admin Ops', 'ops@test.id', 'hash', 'admin', 'admin', 'admin', 1, 1)").run();
      db.sqlite.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES ('sess-ops-99', 99, datetime('now', '+1 day'))").run();

      const detailedRes = await app.request('https://example.test/api/health/detailed', {
        headers: { Cookie: 'session=sess-ops-99' },
      }, env as any);
      expect(detailedRes.status).toBe(200);
      const detailedJson: any = await detailedRes.json();
      expect(detailedJson.data.status).toBe('healthy');
      expect(detailedJson.data.checks.database.status).toBe(true);
      expect(detailedJson.data.checks.storage.status).toBe(true);
      expect(detailedJson.data.checks.image_cache.objects).toBe(0);

      // Decomposed admin sub-routers (/storage/summary & /ai-providers/presets)
      const storageRes = await app.request('https://example.test/api/admin/storage/summary', {
        headers: { Cookie: 'session=sess-ops-99' },
      }, env as any);
      expect(storageRes.status).toBe(200);
      const storageJson: any = await storageRes.json();
      expect(storageJson.data.image_cache).toEqual({ objects: 0, bytes: 0, truncated: false });

      const presetsRes = await app.request('https://example.test/api/admin/ai-providers/presets', {
        headers: { Cookie: 'session=sess-ops-99' },
      }, env as any);
      expect(presetsRes.status).toBe(200);
      const presetsJson: any = await presetsRes.json();
      expect(Array.isArray(presetsJson.data)).toBe(true);
      expect(presetsJson.data.length).toBeGreaterThan(5);

      // 4. Re-exported pure helpers from decomposed kisi.ts work identically
      expect(cleanPromptDebris('[gambar: siklus air] Apa itu hujan?')).toBe('Apa itu hujan?');
      const prompt = buildAssessmentPrompt({
        type: 'pg',
        startNo: 1,
        count: 5,
        mataPelajaran: 'IPAS',
        topik: 'Siklus Air',
        jenjangKelas: 'Kelas 5',
        resolvedCP: 'Murid memahami siklus air',
      });
      expect(prompt).toContain('Siklus Air');
      const sampleQ: any = {
        soal: 'Perhatikan gambar berikut! Organ yang ditunjuk oleh huruf X berfungsi untuk mencerna protein.',
        visual_stimulus: { type: 'organ_pencernaan', params: { pointer: 'lambung' } },
      };
      healUnselectedVisualQuestion(sampleQ);
      expect(sampleQ.soal).not.toMatch(/Perhatikan gambar/i);
      expect(sampleQ.soal.toLowerCase()).toContain('lambung');
    } finally {
      db.close();
    }
  });
});
