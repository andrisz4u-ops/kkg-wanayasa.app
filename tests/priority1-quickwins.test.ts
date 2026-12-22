import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sekolahRoutes from '../src/routes/sekolah';
import absensiRoutes from '../src/routes/absensi';
import { ensureBankSoalTables } from '../src/routes/banksoal';

describe('Priority 1 Quick Wins — Security, Privacy, Performance & CI Gate', () => {
  it('enforces npm test before fleet deployment in .github/workflows/deploy-fleet.yml', () => {
    const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/deploy-fleet.yml'), 'utf8');
    const testIdx = workflow.indexOf('npm test');
    const deployIdx = workflow.indexOf('npm run deploy:fleet');
    expect(testIdx).toBeGreaterThan(-1);
    expect(deployIdx).toBeGreaterThan(testIdx);
  });

  it('strips kop_surat_url, NIP, and alamat from anonymous GET /sekolah while returning full rows to logged-in users', async () => {
    let executedSql = '';
    const fullRow = {
      id: 1,
      nama: 'SDN 2 Nangerang',
      npsn: '20217401',
      tipe: 'negeri',
      alamat: 'Jl. Raya Nangerang',
      kepala_sekolah: 'H. Ujang',
      nip_kepala_sekolah: '197001011995031001',
      kop_surat_url: 'data:image/jpeg;base64,AAAABBBBCCCC',
      is_sekretariat: 1,
      is_sekolah_penggerak: 0,
    };

    const mockDb: any = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes('FROM sessions') && args[0] === 'valid-session') {
              return { id: 7, nama: 'Guru SD', role: 'guru', is_active: 1 };
            }
            return null;
          },
          all: async () => ({ results: [] }),
        }),
        all: async () => {
          executedSql = sql;
          if (sql.includes('SELECT *')) return { results: [fullRow] };
          return {
            results: [{
              id: fullRow.id,
              nama: fullRow.nama,
              npsn: fullRow.npsn,
              tipe: fullRow.tipe,
              is_sekretariat: fullRow.is_sekretariat,
              is_sekolah_penggerak: fullRow.is_sekolah_penggerak,
            }],
          };
        },
      }),
    };

    // 1. Anonymous request -> safe registration fields only
    const anonRes = await sekolahRoutes.request('/', {}, { DB: mockDb });
    expect(anonRes.status).toBe(200);
    const anonBody: any = await anonRes.json();
    expect(executedSql).not.toContain('SELECT *');
    expect(anonBody.data[0]).toEqual({
      id: 1,
      nama: 'SDN 2 Nangerang',
      npsn: '20217401',
      tipe: 'negeri',
      is_sekretariat: 1,
      is_sekolah_penggerak: 0,
    });
    expect(anonBody.data[0].kop_surat_url).toBeUndefined();
    expect(anonBody.data[0].nip_kepala_sekolah).toBeUndefined();

    // 2. Authenticated request -> full school record including kop_surat_url & NIP
    const authRes = await sekolahRoutes.request('/', {
      headers: { Authorization: 'Bearer valid-session' },
    }, { DB: mockDb });
    expect(authRes.status).toBe(200);
    const authBody: any = await authRes.json();
    expect(executedSql).toContain('SELECT *');
    expect(authBody.data[0].kop_surat_url).toContain('data:image/jpeg');
    expect(authBody.data[0].nip_kepala_sekolah).toBe('197001011995031001');
  });

  it('requires authentication on GET /absensi/kegiatan', async () => {
    const mockDb: any = {
      prepare: () => ({
        bind: () => ({ first: async () => null }),
        all: async () => ({ results: [{ id: 1, nama_kegiatan: 'KKG Rutin' }] }),
      }),
    };
    const res = await absensiRoutes.request('/kegiatan', {}, { DB: mockDb });
    expect(res.status).toBe(401);
  });

  it('caches ensureBankSoalTables per D1Database instance so repeated calls run zero DDL queries', async () => {
    const makeMockDb = () => {
      const calls: string[] = [];
      const db: any = {
        calls,
        prepare: (sql: string) => {
          calls.push(sql);
          return {
            bind: () => ({ run: async () => ({}), all: async () => ({ results: [] }), first: async () => null }),
            run: async () => ({}),
            all: async () => ({
              results: [
                { name: 'revision' },
                { name: 'content_hash' },
                { name: 'client_document_id' },
                { name: 'content_write_token' },
                { name: 'copy_source_id' },
                { name: 'copy_source_revision' },
                { name: 'copy_source_hash' },
              ],
            }),
            first: async () => null,
          };
        },
        batch: vi.fn(async () => []),
      };
      return db;
    };

    const db1 = makeMockDb();
    await ensureBankSoalTables(db1);
    const firstCallCount = db1.calls.length;
    expect(firstCallCount).toBeGreaterThan(0);

    // Second call on same DB instance -> 0 new queries
    await ensureBankSoalTables(db1);
    expect(db1.calls.length).toBe(firstCallCount);

    // Fresh DB instance -> still initializes independently
    const db2 = makeMockDb();
    await ensureBankSoalTables(db2);
    expect(db2.calls.length).toBeGreaterThan(0);
  });

  it('uses dynamic import() loaders in games.js instead of eager static imports of heavy game banks', () => {
    const gamesSource = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games.js'), 'utf8');
    // Must not eagerly static-import heavy game engines at top level
    expect(gamesSource).not.toMatch(/^\s*import\s+\{[^}]+\}\s+from\s+['"]\.\/games\/(?:math-duel|snake-ladder|puzzle-race|tug-of-war|word-search|pinisi-duel|meteor-tap|conveyor-sort|jeopardy-quiz|robot-maze)\.js['"]/m);
    expect(gamesSource).not.toMatch(/^\s*import\s+\{[^}]+\}\s+from\s+['"]\.\/tts\.js['"]/m);
    // Must dynamically import all 11 games on demand
    expect(gamesSource).toContain("import('./tts.js')");
    expect(gamesSource).toContain("import('./games/math-duel.js')");
    expect(gamesSource).toContain("import('./games/snake-ladder.js')");
    expect(gamesSource).toContain("import('./games/pinisi-duel.js')");
    expect(gamesSource).toContain("import('./games/meteor-tap.js')");
    expect(gamesSource).toContain("import('./games/conveyor-sort.js')");
    expect(gamesSource).toContain("import('./games/jeopardy-quiz.js')");
    expect(gamesSource).toContain("import('./games/robot-maze.js')");
  });
});
