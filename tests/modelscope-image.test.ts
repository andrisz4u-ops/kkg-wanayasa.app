import { describe, it, expect, vi, afterEach } from 'vitest';
import { UnsplashService } from '../src/services/unsplash';
import { SqliteD1 } from './helpers/sqlite-d1';

// Valid >= 100-byte PNG payload (signature + header + padded data so detectRasterImageMagic passes)
function makeTestPngBytes(totalLength = 128): Uint8Array {
  const bytes = new Uint8Array(totalLength);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 0);
  return bytes;
}

function setupProvidersDb(rows: Array<{ id: number; name: string; slug: string; base_url: string; model: string; api_key: string; priority: number; capability?: string }>) {
  const db = new SqliteD1();
  db.sqlite.exec(`
    CREATE TABLE IF NOT EXISTS ai_providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      api_type TEXT DEFAULT 'openai_compat',
      base_url TEXT NOT NULL,
      model TEXT NOT NULL,
      api_key TEXT NOT NULL,
      priority INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      capability TEXT DEFAULT 'text'
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
  const stmt = db.sqlite.prepare(
    `INSERT INTO ai_providers (id, name, slug, api_type, base_url, model, api_key, priority, is_active, capability)
     VALUES (?, ?, ?, 'openai_compat', ?, ?, ?, ?, 1, ?)`
  );
  for (const r of rows) {
    stmt.run(r.id, r.name, r.slug, r.base_url, r.model, r.api_key, r.priority, r.capability || 'image');
  }
  return db;
}

describe('ModelScope Z-Image-Turbo + Multi-Provider Failover & Tagging', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses ModelScope async task polling first and tags result as provider "scope"', async () => {
    const db = setupProvidersDb([
      {
        id: 1,
        name: 'ModelScope (Z-Image-Turbo Gratis)',
        slug: 'modelscope-image',
        base_url: 'https://api-inference.modelscope.ai/v1',
        model: 'Tongyi-MAI/Z-Image-Turbo',
        api_key: 'ms-test-token-1',
        priority: 1,
      },
      {
        id: 2,
        name: 'Vultr Serverless (Z-Image Turbo)',
        slug: 'vultr-image',
        base_url: 'https://api.vultrinference.com/v1',
        model: 'z-image-turbo',
        api_key: 'vultr-backup-key',
        priority: 2,
      },
    ]);

    const pngBytes = makeTestPngBytes(140);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url === 'https://api-inference.modelscope.ai/v1/images/generations') {
        expect((init?.headers as any)['X-ModelScope-Async-Mode']).toBe('true');
        return new Response(JSON.stringify({ task_id: 'task-abc-123' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://api-inference.modelscope.ai/v1/tasks/task-abc-123') {
        expect((init?.headers as any)['X-ModelScope-Task-Type']).toBe('image_generation');
        return new Response(
          JSON.stringify({
            task_status: 'SUCCEED',
            output_images: ['https://muse-ai.oss-cn-hangzhou.aliyuncs.com/demo/output.png'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url === 'https://muse-ai.oss-cn-hangzhou.aliyuncs.com/demo/output.png') {
        return new Response(Buffer.from(pngBytes), {
          status: 200,
          headers: { 'Content-Type': 'image/png', 'Content-Length': String(pngBytes.byteLength) },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const service = new UnsplashService({ DB: db }, db);
    const result = await service.searchImage('siklus air', 'Siklus Air', 'IPAS', 'clean 2d diagram of water cycle');

    expect(result).not.toBeNull();
    expect(result?.source).toBe('modelscope-ai');
    expect(result?.provider).toBe('scope');
    expect(result?.creditName).toContain('ModelScope');
    expect(result?.url).toMatch(/^data:image\/png;base64,/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('fails over from ModelScope 429 quota error to Vultr ("vultr") seamlessly', async () => {
    const db = setupProvidersDb([
      {
        id: 1,
        name: 'ModelScope Gratis',
        slug: 'modelscope-image',
        base_url: 'https://api-inference.modelscope.ai/v1',
        model: 'Tongyi-MAI/Z-Image-Turbo',
        api_key: 'ms-quota-hit',
        priority: 1,
      },
      {
        id: 2,
        name: 'Vultr Serverless',
        slug: 'vultr-image',
        base_url: 'https://api.vultrinference.com/v1',
        model: 'z-image-turbo',
        api_key: 'vultr-key-ok',
        priority: 2,
      },
    ]);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url === 'https://api-inference.modelscope.ai/v1/images/generations') {
        return new Response(JSON.stringify({ message: 'Daily limit exceeded' }), {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://api.vultrinference.com/v1/images/generations') {
        return new Response(
          JSON.stringify({
            data: [{ url: 'https://ewr2.vultrobjects.com/test/water-cycle.png' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const service = new UnsplashService({ DB: db }, db);
    const result = await service.searchImage('metamorfosis kupu', 'Metamorfosis', 'IPAS', 'butterfly metamorphosis diagram');

    expect(result).not.toBeNull();
    expect(result?.source).toBe('vultr-ai');
    expect(result?.provider).toBe('vultr');
    expect(result?.creditName).toContain('Vultr');
    expect(result?.url).toBe('https://ewr2.vultrobjects.com/test/water-cycle.png');
  });

  it('tags historical Wikimedia Commons results as provider "wiki"', async () => {
    const db = setupProvidersDb([]);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url.includes('id.wikipedia.org/w/api.php')) {
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                '101': {
                  title: 'Soekarno',
                  thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/0/01/Presiden_Sukarno.jpg' },
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const service = new UnsplashService({ DB: db }, db);
    const result = await service.searchImage('Soekarno', 'Foto Soekarno', 'IPS');

    expect(result).not.toBeNull();
    expect(result?.provider).toBe('wiki');
    expect(result?.creditName).toContain('Wikimedia Commons');
  });

  it('prefers ModelScope over older Vultr row when both have the same default priority 100', async () => {
    const db = setupProvidersDb([
      {
        id: 7,
        name: 'Vultr Serverless (Z-Image Turbo)',
        slug: 'vultr-image',
        base_url: 'https://api.vultrinference.com/v1',
        model: 'z-image-turbo',
        api_key: 'vultr-key',
        priority: 100,
      },
      {
        id: 9,
        name: 'ModelScope (Z-Image-Turbo Gratis)',
        slug: 'modelscope-image',
        base_url: 'https://api-inference.modelscope.ai/v1',
        model: 'Tongyi-MAI/Z-Image-Turbo',
        api_key: 'ms-token',
        priority: 100,
      },
    ]);

    const pngBytes = makeTestPngBytes(140);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input.url;
      if (url === 'https://api-inference.modelscope.ai/v1/images/generations') {
        return new Response(JSON.stringify({ output_images: ['https://muse-ai.oss-cn-hangzhou.aliyuncs.com/demo/tie.png'] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://muse-ai.oss-cn-hangzhou.aliyuncs.com/demo/tie.png') {
        return new Response(Buffer.from(pngBytes), {
          status: 200,
          headers: { 'Content-Type': 'image/png', 'Content-Length': String(pngBytes.byteLength) },
        });
      }
      throw new Error(`Should not have fallen back to: ${url}`);
    });

    const service = new UnsplashService({ DB: db }, db);
    const result = await service.searchImage('buah jeruk', 'Buah Jeruk', 'Bahasa Inggris', 'fresh orange fruit illustration');
    expect(result?.provider).toBe('scope');
    expect(result?.source).toBe('modelscope-ai');
  });
});
