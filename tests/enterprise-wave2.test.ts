// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Hono } from 'hono';
import { SqliteD1 } from './helpers/sqlite-d1';
import filesRoutes from '../src/routes/files';
import { persistAssessmentAsset, readOwnedAssessmentAsset } from '../src/lib/assessment-assets';
import {
  cleanupOrphanAssetsForPackage,
  drainDeferredR2GcQueue,
  getAssessmentStorageSummary,
  migrateLegacyAssessmentBlobsToR2,
} from '../src/lib/assessment-asset-gc';
import {
  checkSchoolAiQuota,
  estimateAiCostUsd,
  getAiFinopsSummary,
  upsertSchoolAiQuota,
} from '../src/lib/ai-finops';
import { createR2GovernanceSnapshot, listBackupRuns } from '../src/lib/backup-snapshot';
import {
  buildMarkPrunedSql,
  buildPruneCandidatesSql,
  isSafeScheduledBackupKey,
  parseKeepCount,
  parseWranglerD1Json,
} from '../scripts/backup-retention.mjs';
import { resolveRegionalProfile } from '../src/lib/region-profile';
import { calculateKaldikStats, generate12MonthGrid, mergeKaldikEvents } from '../src/lib/kaldik-calendar-engine';
import { getDefaultOrganizationCity, renderMuatanLokalOptions } from '../public/static/js/lib/region-profile.js';

function createMigratedDb(): SqliteD1 {
  const db = new SqliteD1();
  const dir = join(process.cwd(), 'migrations');
  const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    db.sqlite.exec(readFileSync(join(dir, file), 'utf8'));
  }
  return db;
}

function createMemoryR2(): R2Bucket & { store: Map<string, { bytes: Uint8Array; contentType?: string }> } {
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
  } as any;
}

const TINY_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  ),
);

describe('Wave 2 Enterprise Scale & FinOps Contracts', () => {
  it('stores assessment images under private/assessment-assets/*, blocks public /api/files/* access, migrates legacy BLOBs, and uses deferred R2 GC safely', async () => {
    const db = createMigratedDb();
    const r2 = createMemoryR2();
    try {
      db.sqlite.prepare("INSERT INTO users (id, nama, email, password_hash, role, is_approved) VALUES (10, 'Guru A', 'ga@test.id', 'hash', 'user', 1)").run();

      // 1. Direct persist with R2 writes under private/assessment-assets/{sha256}.png and 0-byte sentinel in D1
      const meta1 = await persistAssessmentAsset(db as any, 10, TINY_PNG, 'image/png', { storage: r2 });
      expect(meta1.storageKey).toMatch(/^private\/assessment-assets\/[0-9a-f]{64}\.png$/);
      expect(r2.store.has(meta1.storageKey!)).toBe(true);

      // Verify /api/files/* strictly blocks both private/assessment-assets/* and legacy assessment-assets/*
      const filesApp = new Hono().route('/api/files', filesRoutes as any);
      const rPrivate = await filesApp.request(`/api/files/${meta1.storageKey}`, {}, { DB: db, STORAGE: r2 } as any);
      expect(rPrivate.status).toBe(404);
      const rLegacyPrefix = await filesApp.request(`/api/files/assessment-assets/${meta1.sha256}.png`, {}, { DB: db, STORAGE: r2 } as any);
      expect(rLegacyPrefix.status).toBe(404);

      const d1Row1 = db.sqlite.prepare('SELECT length(bytes) AS blob_len, storage_key FROM assessment_image_assets WHERE id = ?').get(meta1.id) as any;
      expect(Number(d1Row1.blob_len)).toBe(0);
      expect(d1Row1.storage_key).toBe(meta1.storageKey);

      const readBack = await readOwnedAssessmentAsset(db as any, 10, meta1.id, r2);
      expect(readBack?.bytes).toEqual(TINY_PNG);

      // 2. Legacy D1 BLOB asset migrated one-by-one to private R2
      const legacyId = crypto.randomUUID();
      db.sqlite.prepare(`
        INSERT INTO assessment_image_assets (id, owner_id, mime, byte_length, sha256, bytes)
        VALUES (?, 10, 'image/png', ?, ?, ?)
      `).run(legacyId, TINY_PNG.byteLength, meta1.sha256, TINY_PNG);

      const migRes = await migrateLegacyAssessmentBlobsToR2(db as any, r2, 10);
      expect(migRes.migrated).toBe(1);
      expect(migRes.bytes_offloaded).toBe(TINY_PNG.byteLength);

      const summary = await getAssessmentStorageSummary(db as any);
      expect(summary.r2_assets).toBe(2);
      expect(summary.d1_blob_assets).toBe(0);

      // 3. Deferred GC refcount safety: deleting meta1 enqueues key, drain keeps R2 object while legacyId still references it
      const gc1 = await cleanupOrphanAssetsForPackage(db as any, [meta1.id], r2);
      expect(gc1.deleted_rows).toBe(1);
      expect(gc1.enqueued_r2_keys).toBe(1);
      expect(gc1.deleted_r2_objects).toBe(0);
      expect(await drainDeferredR2GcQueue(db as any, r2, 0)).toBe(0);
      expect(r2.store.has(meta1.storageKey!)).toBe(true);

      // Deleting final reference + draining past grace window deletes R2 object cleanly
      const gc2 = await cleanupOrphanAssetsForPackage(db as any, [legacyId], r2);
      expect(gc2.deleted_rows).toBe(1);
      expect(await drainDeferredR2GcQueue(db as any, r2, 0)).toBe(1);
      expect(r2.store.has(meta1.storageKey!)).toBe(false);
    } finally {
      db.close();
    }
  });

  it('scopes default * quotas per school (no cross-school lockout), exempts admins, and aggregates FinOps telemetry', async () => {
    const db = createMigratedDb();
    try {
      db.sqlite.prepare("INSERT INTO users (id, nama, email, password_hash, role, sekolah, is_approved) VALUES (20, 'Guru A', 'ga@test.id', 'hash', 'user', 'SDN 1 Binaan', 1)").run();
      db.sqlite.prepare("INSERT INTO users (id, nama, email, password_hash, role, sekolah, is_approved) VALUES (21, 'Guru B', 'gb@test.id', 'hash', 'user', 'SDN 2 Binaan', 1)").run();
      db.sqlite.prepare("INSERT INTO users (id, nama, email, password_hash, role, sekolah, is_approved) VALUES (22, 'Admin', 'adm@test.id', 'hash', 'admin', 'SDN 1 Binaan', 1)").run();

      expect(estimateAiCostUsd('deepseek-chat', 'deepseek', 1_000_000, 1_000_000)).toBeCloseTo(0.42, 4);
      expect(estimateAiCostUsd('gemini-2.5-flash', 'gemini', 500_000, 500_000)).toBeCloseTo(0.1875, 4);

      db.sqlite.prepare(`
        INSERT INTO ai_generation_logs (
          user_id, user_nama, sekolah, feature_type, ai_provider, duration_ms,
          prompt_tokens, completion_tokens, total_tokens, model_name, failover_from
        ) VALUES
          (20, 'Guru A', 'SDN 1 Binaan', 'RPP', 'deepseek', 2100, 2000, 3000, 5000, 'deepseek-chat', NULL),
          (20, 'Guru A', 'SDN 1 Binaan', 'ASESMEN', 'gemini', 3400, 4000, 6000, 10000, 'gemini-2.5-flash', 'deepseek')
      `).run();

      // Enable default '*' policy with daily cap = 2 per school
      await upsertSchoolAiQuota(db as any, {
        school_key: '*',
        school_label: 'Default Semua Sekolah (Gugus)',
        daily_request_limit: 2,
        monthly_request_limit: 100,
        monthly_token_limit: 1_000_000,
        monthly_budget_usd: 5,
        is_enabled: true,
      }, 22);

      // SDN 1 Binaan hit 2/2 -> blocked for regular teacher
      const checkSchoolA = await checkSchoolAiQuota(db as any, { id: 20, role: 'user', sekolah: 'SDN 1 Binaan' });
      expect(checkSchoolA.allowed).toBe(false);
      expect(checkSchoolA.reason).toContain('SDN 1 Binaan');

      // SDN 2 Binaan has 0/2 -> STILL ALLOWED under '*' per-school default
      const checkSchoolB = await checkSchoolAiQuota(db as any, { id: 21, role: 'user', sekolah: 'SDN 2 Binaan' });
      expect(checkSchoolB.allowed).toBe(true);

      // Admin from SDN 1 Binaan is exempted from school lockout
      const checkAdmin = await checkSchoolAiQuota(db as any, { id: 22, role: 'admin', sekolah: 'SDN 1 Binaan' });
      expect(checkAdmin.allowed).toBe(true);

      const finops = await getAiFinopsSummary(db as any, 30);
      expect(finops.totals.requests).toBe(2);
      expect(finops.totals.total_tokens).toBe(15000);
      expect(finops.totals.failover_count).toBe(1);
      expect(finops.totals.failover_rate_pct).toBe(50);
    } finally {
      db.close();
    }
  });

  it('creates a private R2 governance snapshot redacting all secrets (API keys, password_hash, pin_hash) and exports signer_profiles', async () => {
    const db = createMigratedDb();
    const r2 = createMemoryR2();
    try {
      db.sqlite.prepare("INSERT INTO users (id, nama, email, password_hash, role, is_approved) VALUES (30, 'Super', 'sup@test.id', 'SUPER_SECRET_HASH', 'admin', 1)").run();
      db.sqlite.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('email_api_key', 'SECRET_RESEND_KEY_999'), ('mistral_api_key', 'SECRET_MISTRAL_888'), ('nama_kkg', 'KKG Audit')").run();
      db.sqlite.prepare("INSERT OR REPLACE INTO signer_profiles (role_type, nama_gelar, nip, pin_hash) VALUES ('ketua_kkg', 'Ketua Test', '123456', 'SECRET_PIN_HASH_777')").run();

      const record = await createR2GovernanceSnapshot(db as any, r2, 30, 'Unit test snapshot');

      expect(record.r2_key).toMatch(/^private\/backups\/snapshots\/\d{4}-\d{2}-\d{2}\/d1-snapshot-.*\.json$/);
      expect(record.checksum_sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(record.skipped_tables).toEqual([]);

      const storedObj = r2.store.get(record.r2_key);
      expect(storedObj).toBeDefined();
      const jsonText = new TextDecoder().decode(storedObj!.bytes);
      expect(jsonText).toContain('KKG Audit');
      expect(jsonText).toContain('Ketua Test');
      expect(jsonText).not.toContain('SUPER_SECRET_HASH');
      expect(jsonText).not.toContain('SECRET_RESEND_KEY_999');
      expect(jsonText).not.toContain('SECRET_MISTRAL_888');
      expect(jsonText).not.toContain('SECRET_PIN_HASH_777');

      const history = await listBackupRuns(db as any, 5);
      expect(history).toHaveLength(1);
      expect(history[0].r2_key).toBe(record.r2_key);

      // Creating 5 more manual snapshots (6 total) should auto-prune the 2 oldest from R2 (keep latest 4)
      for (let i = 0; i < 5; i++) {
        await createR2GovernanceSnapshot(db as any, r2, 30, `Snapshot #${i + 2}`);
      }
      expect(r2.store.size).toBe(4);
      const allManualRuns = db.sqlite
        .prepare("SELECT id, r2_key, status, notes FROM backup_runs WHERE backup_type = 'manual_snapshot' ORDER BY id ASC")
        .all() as Array<{ id: number; r2_key: string; status: string; notes: string }>;
      expect(allManualRuns).toHaveLength(6);
      expect(allManualRuns[0].notes).toContain('[pruned]');
      expect(allManualRuns[1].notes).toContain('[pruned]');
      expect(allManualRuns[2].notes).not.toContain('[pruned]');
      expect(r2.store.has(allManualRuns[0].r2_key)).toBe(false);
      expect(r2.store.has(allManualRuns[5].r2_key)).toBe(true);
    } finally {
      db.close();
    }
  });

  it('enforces safe scheduled backup rolling retention helpers and Wrangler JSON parsing against real backup_runs schema', () => {
    expect(parseKeepCount(undefined)).toBe(4);
    expect(parseKeepCount('2')).toBe(2);
    expect(() => parseKeepCount('0')).toThrow();
    expect(() => parseKeepCount('53')).toThrow();
    expect(() => parseKeepCount('4; DROP TABLE backup_runs')).toThrow();

    expect(isSafeScheduledBackupKey('private/backups/d1/2026-12-20/kkg-kiarapedes-db-2026-12-20T09-40-40-534Z.sql.gz')).toBe(true);
    expect(isSafeScheduledBackupKey('private/backups/d1/../materi/a.sql.gz')).toBe(false);
    expect(isSafeScheduledBackupKey('materi/modul.pdf')).toBe(false);
    expect(isSafeScheduledBackupKey('private/assessment-assets/abc.png')).toBe(false);

    const noisyStdout = [
      'Proxy environment variables detected. We will use your proxy.',
      '[',
      '  {',
      '    "results": [',
      '      { "id": 1, "r2_key": "private/backups/d1/2026-11-01/kkg-wanayasa-db-2026-11-01T19-00-00-000Z.sql.gz" }',
      '    ],',
      '    "success": true',
      '  }',
      ']',
      '🪵 Logs were written to wrangler.log',
    ].join('\n');
    const parsed = parseWranglerD1Json(noisyStdout);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe(1);

    const db = createMigratedDb();
    try {
      // Insert 6 completed scheduled backups + 1 failed run (failed runs must never displace healthy backups)
      for (let i = 1; i <= 6; i++) {
        db.sqlite.prepare(`
          INSERT INTO backup_runs (backup_type, r2_key, size_bytes, status, notes, created_at)
          VALUES ('scheduled_sql', ?, 1024, 'completed', 'Weekly run', ?)
        `).run(
          `private/backups/d1/2026-11-0${i}/kkg-wanayasa-db-2026-11-0${i}T19-00-00-000Z.sql.gz`,
          `2026-11-0${i} 19:00:00`,
        );
      }
      db.sqlite.prepare(`
        INSERT INTO backup_runs (backup_type, r2_key, size_bytes, status, notes, created_at)
        VALUES ('scheduled_sql', 'private/backups/d1/2026-11-07/kkg-wanayasa-db-2026-11-07T19-00-00-000Z.sql.gz', 0, 'failed', 'D1 export failed', '2026-11-07 19:00:00')
      `).run();

      const candidates = db.sqlite.prepare(buildPruneCandidatesSql(4)).all() as Array<{ id: number; r2_key: string }>;
      expect(candidates).toHaveLength(2);
      expect(candidates.map(c => c.id)).toEqual([2, 1]);

      for (const c of candidates) {
        db.sqlite.exec(buildMarkPrunedSql(c.id));
      }

      // Second query must return 0 candidates (idempotent, respects CHECK constraint)
      const remaining = db.sqlite.prepare(buildPruneCandidatesSql(4)).all();
      expect(remaining).toHaveLength(0);
    } finally {
      db.close();
    }
  });

  it('nationalizes Muatan Lokal and Kaldik Calendar Engine cleanly for non-Purwakarta custom regions', () => {
    const pwk = resolveRegionalProfile({ region_profile: 'purwakarta', kabupaten: 'Kab. Purwakarta' });
    expect(pwk.usesPurwakartaRegulations).toBe(true);
    expect(pwk.muatanLokal.map(m => m.value)).toEqual(['B.Sunda', 'Tatanen di Bale Atikan', 'AKPK']);

    const custom = resolveRegionalProfile({
      region_profile: 'custom',
      kabupaten: 'Kab. Sleman',
      muatan_lokal_list: 'Bahasa Jawa, Batik Nusantara',
    });
    expect(custom.usesPurwakartaRegulations).toBe(false);
    expect(custom.muatanLokal.map(m => m.value)).toEqual(['Bahasa Jawa', 'Batik Nusantara']);

    const customHtml = renderMuatanLokalOptions('Bahasa Jawa', {
      region_profile: 'custom',
      kabupaten: 'Kab. Sleman',
      muatan_lokal_list: 'Bahasa Jawa, Batik Nusantara',
    });
    expect(customHtml).toContain('Bahasa Jawa');
    expect(customHtml).not.toContain('Tatanen di Bale Atikan');
    expect(customHtml).not.toContain('AKPK');
    expect(getDefaultOrganizationCity({ region_profile: 'custom', kabupaten: 'Kab. Sleman' })).toBe('Kab. Sleman');

    const nationalEvents = mergeKaldikEvents([], true, 'custom');
    expect(nationalEvents.some(ev => ev.kategori === 'purwakarta' && ev.badgeLabel !== 'MPLS')).toBe(false);
    const grid = generate12MonthGrid(nationalEvents, { sistemHariSekolah: '5-hari' });
    const stats = calculateKaldikStats(grid, {
      sistemHariSekolah: '5-hari',
      regionProfile: 'custom',
      kabupatenLabel: 'Kab. Sleman',
    });
    expect(stats.dasarHukumPusat.length).toBeGreaterThan(0);
    expect(JSON.stringify(stats.dasarHukumPurwakarta)).not.toContain('Purwakarta');
    expect(JSON.stringify(stats.dasarHukumPurwakarta)).toContain('Kab. Sleman');
  });
});
