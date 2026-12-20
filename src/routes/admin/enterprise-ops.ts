import { Hono } from 'hono';
import { successResponse, Errors } from '../../lib/response';
import { buildAuditStatement } from '../../lib/audit';
import { rateLimitMiddleware } from '../../lib/ratelimit';
import { buildUpsertSchoolAiQuotaStatement, getAiFinopsSummary, listSchoolAiQuotas } from '../../lib/ai-finops';
import { getAssessmentStorageSummary, migrateLegacyAssessmentBlobsToR2, sweepOrphanAssessmentAssets } from '../../lib/assessment-asset-gc';
import { getImageCacheSummary, purgeImageCache } from '../../lib/image-cache';
import { createR2GovernanceSnapshot, listBackupRuns } from '../../lib/backup-snapshot';
import { logger } from '../../lib/logger';
import { isStrictAdminUser } from './shared';
import type { AppBindings, AppVariables } from '../../types/env';

const enterpriseOps = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

const backupSnapshotRateLimit = rateLimitMiddleware({ maxRequests: 5, windowMs: 5 * 60 * 1000, keyPrefix: 'admin-backup-snapshot' });
const storageOpRateLimit = rateLimitMiddleware({ maxRequests: 15, windowMs: 60 * 1000, keyPrefix: 'admin-storage-op' });

enterpriseOps.get('/ai/finops', async (c) => {
  try {
    const rawDays = Number(c.req.query('days') || 30);
    const days = Number.isFinite(rawDays) ? rawDays : 30;
    const summary = await getAiFinopsSummary(c.env.DB, days);
    return successResponse(c, {
      ...summary,
      truncated: Boolean(summary.truncated),
      by_provider: summary.by_provider || [],
      by_school: summary.by_school || [],
    });
  } catch (err: any) {
    logger.error('AI FinOps summary error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal memuat ringkasan FinOps AI');
  }
});

enterpriseOps.get('/ai/quotas', async (c) => {
  try {
    const quotas = await listSchoolAiQuotas(c.env.DB);
    return successResponse(c, quotas);
  } catch (err: any) {
    logger.error('List AI quotas error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal memuat kebijakan kuota AI');
  }
});

enterpriseOps.put('/ai/quotas', storageOpRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    if (!isStrictAdminUser(currentUser)) {
      return Errors.forbidden(c, 'Hanya administrator yang dapat mengubah kuota AI');
    }
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return Errors.validation(c, 'Payload kuota AI tidak valid');
    }
    const schoolKey = String(body.school_key || '*').trim();
    const schoolLabel = String(body.school_label || (schoolKey === '*' ? 'Default Semua Sekolah (Gugus)' : schoolKey)).trim();
    if (!schoolLabel) return Errors.validation(c, 'Nama sekolah atau target kuota wajib diisi');

    const safeNum = (v: unknown, fb: number) => (Number.isFinite(Number(v)) ? Number(v) : fb);
    const { statement, policy: saved } = buildUpsertSchoolAiQuotaStatement(c.env.DB, {
      school_key: schoolKey,
      school_label: schoolLabel,
      daily_request_limit: safeNum(body.daily_request_limit, 150),
      monthly_request_limit: safeNum(body.monthly_request_limit, 3000),
      monthly_token_limit: safeNum(body.monthly_token_limit, 6000000),
      monthly_budget_usd: safeNum(body.monthly_budget_usd, 15),
      is_enabled: Boolean(body.is_enabled),
    }, Number(currentUser.id));

    await c.env.DB.batch([
      statement,
      buildAuditStatement(c.env.DB, {
        user_id: Number(currentUser.id),
        action: 'ADMIN_ACTION',
        entity_type: 'ai_school_quotas',
        details: { action: 'UPSERT_AI_QUOTA', ...saved },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(c, saved, 'Kebijakan kuota AI berhasil disimpan');
  } catch (err: any) {
    logger.error('Upsert AI quota error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal menyimpan kuota AI');
  }
});

enterpriseOps.get('/storage/summary', async (c) => {
  try {
    const [summary, imageCache] = await Promise.all([
      getAssessmentStorageSummary(c.env.DB),
      getImageCacheSummary(c.env.STORAGE as any, 500),
    ]);
    return successResponse(c, {
      ...summary,
      pending_r2_gc: Number(summary?.pending_r2_gc || 0),
      r2_binding_available: Boolean(c.env.STORAGE),
      image_cache: {
        objects: Number(imageCache?.objects || 0),
        bytes: Number(imageCache?.bytes || 0),
        truncated: Boolean(imageCache?.truncated),
      },
    });
  } catch (err: any) {
    logger.error('Storage summary error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal memuat ringkasan penyimpanan aset');
  }
});

enterpriseOps.post('/storage/migrate-r2', storageOpRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    if (!isStrictAdminUser(currentUser)) {
      return Errors.forbidden(c, 'Hanya administrator yang dapat memigrasikan BLOB ke R2');
    }
    if (!c.env.STORAGE) {
      return Errors.badRequest(c, 'Binding R2 STORAGE belum tersedia pada lingkungan ini');
    }
    const body = await c.req.json().catch(() => ({}));
    const rawLimit = Number(body?.limit ?? 15);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 15;
    const result = await migrateLegacyAssessmentBlobsToR2(c.env.DB, c.env.STORAGE, limit);

    await c.env.DB.batch([
      buildAuditStatement(c.env.DB, {
        user_id: Number(currentUser.id),
        action: 'ADMIN_ACTION',
        entity_type: 'assessment_image_assets',
        details: { action: 'MIGRATE_BLOBS_TO_R2', ...result },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(c, result, `Migrasi selesai: ${result.migrated} aset dipindahkan ke R2`);
  } catch (err: any) {
    logger.error('Migrate R2 error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal memigrasikan aset gambar ke R2');
  }
});

enterpriseOps.post('/storage/gc', storageOpRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    if (!isStrictAdminUser(currentUser)) {
      return Errors.forbidden(c, 'Hanya administrator yang dapat menjalankan pembersihan aset yatim');
    }
    const body = await c.req.json().catch(() => ({}));
    const rawHours = Number(body?.older_than_hours ?? 24);
    const rawLimit = Number(body?.limit ?? 100);
    const olderThanHours = Number.isFinite(rawHours) ? Math.max(1, rawHours) : 24;
    const limit = Number.isFinite(rawLimit) ? rawLimit : 100;
    const [result, cachePurge] = await Promise.all([
      sweepOrphanAssessmentAssets(c.env.DB, c.env.STORAGE, olderThanHours, limit),
      purgeImageCache(c.env.STORAGE as any, { onlyExpired: true, limit: 200 }),
    ]);

    await c.env.DB.batch([
      buildAuditStatement(c.env.DB, {
        user_id: Number(currentUser.id),
        action: 'ADMIN_ACTION',
        entity_type: 'assessment_image_assets',
        details: { action: 'GC_ORPHAN_ASSETS', ...result, image_cache_purged: cachePurge.deleted },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(
      c,
      { ...result, image_cache_purged: cachePurge.deleted },
      `Pembersihan selesai: ${result.deleted_rows} aset yatim & ${cachePurge.deleted} cache gambar kedaluwarsa dihapus`
    );
  } catch (err: any) {
    logger.error('GC orphan assets error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal membersihkan aset gambar yatim');
  }
});

enterpriseOps.post('/storage/image-cache/purge', storageOpRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    if (!isStrictAdminUser(currentUser)) {
      return Errors.forbidden(c, 'Hanya administrator yang dapat membersihkan cache gambar R2');
    }
    if (!c.env.STORAGE) {
      return Errors.badRequest(c, 'Binding R2 STORAGE belum tersedia pada lingkungan ini');
    }
    const body = await c.req.json().catch(() => ({}));
    const onlyExpired = (body?.all === true || body?.only_expired === false) ? false : true;
    const rawLimit = Number(body?.limit ?? 300);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(500, Math.floor(rawLimit))) : 300;

    const result = await purgeImageCache(c.env.STORAGE as any, { onlyExpired, limit });

    await c.env.DB.batch([
      buildAuditStatement(c.env.DB, {
        user_id: Number(currentUser.id),
        action: 'ADMIN_ACTION',
        entity_type: 'r2_image_cache',
        details: { action: 'PURGE_IMAGE_CACHE', only_expired: onlyExpired, limit, ...result },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(
      c,
      { ...result, only_expired: onlyExpired },
      `Cache gambar dibersihkan: ${result.deleted} dari ${result.scanned} objek dihapus`
    );
  } catch (err: any) {
    logger.error('Purge image cache error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal membersihkan cache gambar R2');
  }
});

enterpriseOps.get('/backup/history', async (c) => {
  try {
    const currentUser: any = c.get('user');
    if (!isStrictAdminUser(currentUser)) {
      return Errors.forbidden(c, 'Riwayat backup hanya tersedia untuk administrator');
    }
    const rawLimit = Number(c.req.query('limit') || 15);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 15;
    const runs = await listBackupRuns(c.env.DB, limit);
    return successResponse(c, {
      r2_binding_available: Boolean(c.env.STORAGE),
      runs,
    });
  } catch (err: any) {
    logger.error('Backup history error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal memuat riwayat backup D1');
  }
});

enterpriseOps.post('/backup/snapshot', backupSnapshotRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    if (!isStrictAdminUser(currentUser)) {
      return Errors.forbidden(c, 'Hanya administrator yang dapat membuat snapshot backup D1');
    }
    if (!c.env.STORAGE) {
      return Errors.badRequest(c, 'Binding R2 STORAGE belum tersedia pada lingkungan ini');
    }
    const body = await c.req.json().catch(() => ({}));
    const notes = typeof body?.notes === 'string' ? body.notes.trim() : undefined;
    const record = await createR2GovernanceSnapshot(c.env.DB, c.env.STORAGE, Number(currentUser.id), notes);

    await c.env.DB.batch([
      buildAuditStatement(c.env.DB, {
        user_id: Number(currentUser.id),
        action: 'ADMIN_ACTION',
        entity_type: 'backup_runs',
        details: { action: 'CREATE_R2_BACKUP_SNAPSHOT', r2_key: record.r2_key, size_bytes: record.size_bytes, row_count: record.row_count },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(c, record, 'Snapshot backup D1 berhasil disimpan ke R2 privat');
  } catch (err: any) {
    logger.error('Create backup snapshot error', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal membuat snapshot backup D1 ke R2');
  }
});

export default enterpriseOps;
