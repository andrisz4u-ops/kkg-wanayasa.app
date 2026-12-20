import {
  assessmentAssetR2Key,
  isValidAssessmentAssetR2Key,
  type AssessmentImageMime,
  type R2StorageLike,
} from './assessment-assets';

export interface StorageSummary {
  total_assets: number;
  r2_assets: number;
  r2_bytes: number;
  d1_blob_assets: number;
  d1_blob_bytes: number;
  orphan_assets: number;
  orphan_bytes: number;
  pending_r2_gc: number;
}

export interface MigrateR2Result {
  migrated: number;
  bytes_offloaded: number;
  skipped: number;
  errors: number;
}

export interface GarbageCollectResult {
  deleted_rows: number;
  freed_logical_bytes: number;
  enqueued_r2_keys: number;
  deleted_r2_objects: number;
}

function isMissingColumnOrTable(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return msg.includes('no such column') || msg.includes('has no column named') || msg.includes('no such table');
}

function clampFiniteInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

export async function getAssessmentStorageSummary(db: D1Database): Promise<StorageSummary> {
  try {
    const row: any = await db.prepare(`
      SELECT
        COUNT(*) AS total_assets,
        SUM(CASE WHEN storage_key IS NOT NULL AND storage_key != '' THEN 1 ELSE 0 END) AS r2_assets,
        COALESCE(SUM(CASE WHEN storage_key IS NOT NULL AND storage_key != '' THEN byte_length ELSE 0 END), 0) AS r2_bytes,
        SUM(CASE WHEN (storage_key IS NULL OR storage_key = '') AND length(bytes) > 0 THEN 1 ELSE 0 END) AS d1_blob_assets,
        COALESCE(SUM(CASE WHEN (storage_key IS NULL OR storage_key = '') AND length(bytes) > 0 THEN length(bytes) ELSE 0 END), 0) AS d1_blob_bytes
      FROM assessment_image_assets
    `).first();

    const orphan: any = await db.prepare(`
      SELECT COUNT(*) AS orphan_assets, COALESCE(SUM(a.byte_length), 0) AS orphan_bytes
      FROM assessment_image_assets a
      LEFT JOIN bank_soal_assets ba ON ba.asset_id = a.id
      WHERE ba.asset_id IS NULL
    `).first().catch(() => ({ orphan_assets: 0, orphan_bytes: 0 }));

    const pendingGc: any = await db.prepare(
      'SELECT COUNT(*) AS cnt FROM r2_gc_queue'
    ).first().catch(() => ({ cnt: 0 }));

    return {
      total_assets: Number(row?.total_assets || 0),
      r2_assets: Number(row?.r2_assets || 0),
      r2_bytes: Number(row?.r2_bytes || 0),
      d1_blob_assets: Number(row?.d1_blob_assets || 0),
      d1_blob_bytes: Number(row?.d1_blob_bytes || 0),
      orphan_assets: Number(orphan?.orphan_assets || 0),
      orphan_bytes: Number(orphan?.orphan_bytes || 0),
      pending_r2_gc: Number(pendingGc?.cnt || 0),
    };
  } catch (err) {
    if (!isMissingColumnOrTable(err)) throw err;
    const row: any = await db.prepare(`
      SELECT COUNT(*) AS total_assets, COALESCE(SUM(byte_length), 0) AS d1_blob_bytes
      FROM assessment_image_assets
    `).first().catch(() => ({ total_assets: 0, d1_blob_bytes: 0 }));
    return {
      total_assets: Number(row?.total_assets || 0),
      r2_assets: 0,
      r2_bytes: 0,
      d1_blob_assets: Number(row?.total_assets || 0),
      d1_blob_bytes: Number(row?.d1_blob_bytes || 0),
      orphan_assets: 0,
      orphan_bytes: 0,
      pending_r2_gc: 0,
    };
  }
}

/**
 * Migrate legacy D1-stored assessment image BLOBs to content-addressed private R2 keys
 * (`private/assessment-assets/{sha256}.{ext}`) one BLOB at a time under a strict memory budget (<= 16 MiB)
 * so Cloudflare Workers isolates (128 MiB) never OOM.
 */
export async function migrateLegacyAssessmentBlobsToR2(
  db: D1Database,
  storage: R2StorageLike,
  limit = 15,
): Promise<MigrateR2Result> {
  const safeLimit = clampFiniteInt(limit, 15, 1, 25);
  const MAX_BATCH_BYTES = 16 * 1024 * 1024;

  // Fetch metadata ONLY first to keep D1 response small
  const metaRows = (await db.prepare(`
    SELECT id, mime, byte_length, sha256
    FROM assessment_image_assets
    WHERE (storage_key IS NULL OR storage_key = '') AND length(bytes) > 0
    ORDER BY created_at ASC
    LIMIT ?
  `).bind(safeLimit).all()).results as any[];

  let migrated = 0;
  let bytesOffloaded = 0;
  let skipped = 0;
  let errors = 0;

  for (const meta of metaRows || []) {
    if (bytesOffloaded > 0 && bytesOffloaded + Number(meta.byte_length || 0) > MAX_BATCH_BYTES) {
      break;
    }
    try {
      const blobRow: any = await db.prepare(
        'SELECT bytes FROM assessment_image_assets WHERE id = ? AND (storage_key IS NULL OR storage_key = \'\')'
      ).bind(meta.id).first();
      if (!blobRow) { skipped++; continue; }

      const raw = blobRow.bytes;
      let bytes: Uint8Array;
      if (raw instanceof ArrayBuffer) bytes = new Uint8Array(raw);
      else if (ArrayBuffer.isView(raw)) bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
      else if (Array.isArray(raw)) bytes = Uint8Array.from(raw);
      else { skipped++; continue; }

      if (!bytes.byteLength || bytes.byteLength !== Number(meta.byte_length)) {
        skipped++;
        continue;
      }

      const key = assessmentAssetR2Key(String(meta.sha256), String(meta.mime) as AssessmentImageMime);
      // Clear any deferred GC marker before putting so concurrent sweep cannot race
      await db.prepare('DELETE FROM r2_gc_queue WHERE storage_key = ?').bind(key).run().catch(() => {});

      const existingHead = await storage.head(key).catch(() => null);
      if (!existingHead) {
        await storage.put(key, bytes, {
          httpMetadata: { contentType: String(meta.mime) },
          customMetadata: { sha256: String(meta.sha256), source: 'd1-migration' },
        });
      }

      const updateRes = await db.prepare(`
        UPDATE assessment_image_assets
        SET storage_key = ?, bytes = X''
        WHERE id = ? AND (storage_key IS NULL OR storage_key = '')
      `).bind(key, meta.id).run();

      if (Number(updateRes.meta?.changes || 0) === 1) {
        migrated++;
        bytesOffloaded += bytes.byteLength;
      } else {
        skipped++;
      }
    } catch (err) {
      console.error('[AssessmentStorage] Failed migrating asset to R2:', meta?.id, err);
      errors++;
    }
  }

  return { migrated, bytes_offloaded: bytesOffloaded, skipped, errors };
}

async function enqueueCandidateR2Keys(db: D1Database, keys: Set<string>): Promise<number> {
  let enqueued = 0;
  for (const key of keys) {
    if (!isValidAssessmentAssetR2Key(key)) continue;
    try {
      await db.prepare(
        'INSERT INTO r2_gc_queue (storage_key, enqueued_at) VALUES (?, CURRENT_TIMESTAMP) ON CONFLICT(storage_key) DO UPDATE SET enqueued_at = CURRENT_TIMESTAMP'
      ).bind(key).run();
      enqueued++;
    } catch (err) {
      if (!isMissingColumnOrTable(err)) {
        console.warn('[AssessmentGC] Failed to enqueue R2 key:', key, err);
      }
    }
  }
  return enqueued;
}

/**
 * Drain R2 objects that were enqueued at least `graceMinutes` ago AND still have zero D1 references.
 * Deferred grace-window deletion eliminates the TOCTOU race with concurrent uploads/migrations.
 */
export async function drainDeferredR2GcQueue(
  db: D1Database,
  storage?: R2StorageLike,
  graceMinutes = 60,
  limit = 100,
): Promise<number> {
  if (!storage) return 0;
  const safeGrace = clampFiniteInt(graceMinutes, 60, 0, 10080);
  const safeLimit = clampFiniteInt(limit, 100, 1, 500);
  const modifier = `-${safeGrace} minutes`;

  let queued: any[] = [];
  try {
    queued = (await db.prepare(`
      SELECT storage_key FROM r2_gc_queue
      WHERE datetime(enqueued_at) <= datetime('now', ?)
      ORDER BY enqueued_at ASC
      LIMIT ?
    `).bind(modifier, safeLimit).all()).results as any[];
  } catch (err) {
    if (isMissingColumnOrTable(err)) return 0;
    throw err;
  }

  let deleted = 0;
  for (const row of queued || []) {
    const key = String(row.storage_key || '');
    if (!isValidAssessmentAssetR2Key(key)) {
      await db.prepare('DELETE FROM r2_gc_queue WHERE storage_key = ?').bind(key).run().catch(() => {});
      continue;
    }
    try {
      const ref: any = await db.prepare(
        'SELECT 1 AS used FROM assessment_image_assets WHERE storage_key = ? LIMIT 1'
      ).bind(key).first();
      if (!ref) {
        await storage.delete(key);
        deleted++;
      }
      await db.prepare('DELETE FROM r2_gc_queue WHERE storage_key = ?').bind(key).run();
    } catch (err) {
      console.warn('[AssessmentGC] Deferred R2 delete skipped for key:', key, err);
    }
  }
  return deleted;
}

/**
 * Clean up assessment_image_assets rows that belonged to a deleted bank_soal package
 * using atomic DELETE ... RETURNING and enqueue candidate R2 keys for safe deferred deletion.
 */
export async function cleanupOrphanAssetsForPackage(
  db: D1Database,
  assetIds: string[],
  _storage?: R2StorageLike,
): Promise<GarbageCollectResult> {
  const uniqueIds = [...new Set(assetIds.filter(Boolean))];
  if (!uniqueIds.length) {
    return { deleted_rows: 0, freed_logical_bytes: 0, enqueued_r2_keys: 0, deleted_r2_objects: 0 };
  }

  let deletedRows = 0;
  let freedBytes = 0;
  const candidateR2Keys = new Set<string>();

  for (const assetId of uniqueIds) {
    try {
      let deletedRow: any = null;
      try {
        deletedRow = await db.prepare(`
          DELETE FROM assessment_image_assets
          WHERE id = ? AND NOT EXISTS (SELECT 1 FROM bank_soal_assets WHERE asset_id = ?)
          RETURNING byte_length, storage_key
        `).bind(assetId, assetId).first();
      } catch (err) {
        if (!isMissingColumnOrTable(err)) throw err;
        deletedRow = await db.prepare(`
          DELETE FROM assessment_image_assets
          WHERE id = ? AND NOT EXISTS (SELECT 1 FROM bank_soal_assets WHERE asset_id = ?)
          RETURNING byte_length
        `).bind(assetId, assetId).first();
      }
      if (deletedRow) {
        deletedRows++;
        freedBytes += Number(deletedRow.byte_length || 0);
        if (deletedRow.storage_key) candidateR2Keys.add(String(deletedRow.storage_key));
      }
    } catch (err) {
      console.warn('[AssessmentGC] Package orphan cleanup failed for asset:', assetId, err);
    }
  }

  const enqueuedR2Keys = await enqueueCandidateR2Keys(db, candidateR2Keys);
  return {
    deleted_rows: deletedRows,
    freed_logical_bytes: freedBytes,
    enqueued_r2_keys: enqueuedR2Keys,
    deleted_r2_objects: 0,
  };
}

/**
 * Sweep orphaned assessment_image_assets older than `olderThanHours` (>= 1h) not linked to any bank_soal package,
 * enqueue their R2 keys into `r2_gc_queue`, and drain R2 keys past the deferred grace period.
 */
export async function sweepOrphanAssessmentAssets(
  db: D1Database,
  storage?: R2StorageLike,
  olderThanHours = 24,
  limit = 100,
  r2GraceMinutes = 60,
): Promise<GarbageCollectResult> {
  const safeHours = clampFiniteInt(olderThanHours, 24, 1, 720);
  const safeLimit = clampFiniteInt(limit, 100, 1, 500);
  const cutoffModifier = `-${safeHours} hours`;

  const orphanIds = (await db.prepare(`
    SELECT a.id
    FROM assessment_image_assets a
    LEFT JOIN bank_soal_assets ba ON ba.asset_id = a.id
    WHERE ba.asset_id IS NULL
      AND datetime(a.created_at) <= datetime('now', ?)
    ORDER BY a.created_at ASC
    LIMIT ?
  `).bind(cutoffModifier, safeLimit).all()).results as any[];

  let deletedRows = 0;
  let freedBytes = 0;
  const candidateR2Keys = new Set<string>();

  for (const row of orphanIds || []) {
    let deletedRow: any = null;
    try {
      deletedRow = await db.prepare(`
        DELETE FROM assessment_image_assets
        WHERE id = ? AND NOT EXISTS (SELECT 1 FROM bank_soal_assets WHERE asset_id = ?)
        RETURNING byte_length, storage_key
      `).bind(row.id, row.id).first();
    } catch (err) {
      if (!isMissingColumnOrTable(err)) throw err;
      deletedRow = await db.prepare(`
        DELETE FROM assessment_image_assets
        WHERE id = ? AND NOT EXISTS (SELECT 1 FROM bank_soal_assets WHERE asset_id = ?)
        RETURNING byte_length
      `).bind(row.id, row.id).first();
    }
    if (deletedRow) {
      deletedRows++;
      freedBytes += Number(deletedRow.byte_length || 0);
      if (deletedRow.storage_key) candidateR2Keys.add(String(deletedRow.storage_key));
    }
  }

  const enqueuedR2Keys = await enqueueCandidateR2Keys(db, candidateR2Keys);
  const deletedR2Objects = await drainDeferredR2GcQueue(db, storage, r2GraceMinutes, safeLimit);

  return {
    deleted_rows: deletedRows,
    freed_logical_bytes: freedBytes,
    enqueued_r2_keys: enqueuedR2Keys,
    deleted_r2_objects: deletedR2Objects,
  };
}
