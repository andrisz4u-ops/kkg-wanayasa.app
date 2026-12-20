/**
 * Dashboard Analytics Routes
 * Provides statistics and overview data for the dashboard
 */

import { Hono } from 'hono';
import { getCookie, getCurrentUser } from '../lib/auth';
import { getEffectiveRole, hasPermission, PERMISSIONS } from '../lib/permissions';
import { successResponse, Errors } from '../lib/response';
import { logger } from '../lib/logger';

// Types
interface DashboardEnv {
    DB: D1Database;
}

const dashboard = new Hono<{ Bindings: DashboardEnv }>();

const APP_VERSION = '2.1.0';
const ACTIVE_APPROVED_USER_SQL = '(is_active = 1 OR is_active IS NULL) AND is_approved = 1';
const SECTION_DEDUPE_SQL = "NOT (feature_type = 'PROGRAM_SEKOLAH_SECTION' AND COALESCE(mata_pelajaran, '') NOT LIKE '%_bab1')";

function canAccessAdminInsights(user: any): boolean {
    if (!user) return false;
    const role = getEffectiveRole(user);
    return role === 'super_admin' || role === 'admin' || role === 'operator';
}

function canViewAllSuratActivity(user: any): boolean {
    if (!user) return false;
    const role = getEffectiveRole(user);
    return canAccessAdminInsights(user) || role === 'ketua_kkg' || hasPermission(role, PERMISSIONS.SURAT_MANAGE);
}

// ============================================
// Quick Stats
// ============================================

interface QuickStats {
    totalAnggota: number;
    kegiatanBerjalan: number;
    materiTersedia: number;
    suratDibuat: number;
    forumAktif: number;
}

/**
 * GET /api/dashboard/stats
 * Get quick statistics for dashboard
 */
dashboard.get('/stats', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const db = c.env.DB;

        // Run all queries in parallel (WIB +7 hours boundaries, active & approved members)
        const [
            anggotaResult,
            kegiatanResult,
            materiResult,
            suratResult,
            forumResult,
        ] = await Promise.all([
            db.prepare(`SELECT COUNT(*) as count FROM users WHERE ${ACTIVE_APPROVED_USER_SQL}`).first(),
            db.prepare(`
        SELECT COUNT(*) as count FROM kegiatan 
        WHERE DATE(tanggal) >= DATE('now', '+7 hours', '-7 days')
      `).first(),
            db.prepare('SELECT COUNT(*) as count FROM materi').first(),
            db.prepare('SELECT COUNT(*) as count FROM surat_undangan').first(),
            db.prepare(`
        SELECT COUNT(*) as count FROM forum_threads 
        WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-30 days')
      `).first(),
        ]);

        const stats: QuickStats = {
            totalAnggota: Number((anggotaResult as any)?.count || 0),
            kegiatanBerjalan: Number((kegiatanResult as any)?.count || 0),
            materiTersedia: Number((materiResult as any)?.count || 0),
            suratDibuat: Number((suratResult as any)?.count || 0),
            forumAktif: Number((forumResult as any)?.count || 0),
        };

        logger.info('Dashboard stats fetched', { userId: user.id });
        return successResponse(c, stats);
    } catch (error: any) {
        logger.error('Failed to fetch dashboard stats', error);
        return Errors.internal(c);
    }
});

// ============================================
// Recent Activity
// ============================================

interface ActivityItem {
    id: number;
    type: 'kegiatan' | 'materi' | 'surat' | 'forum' | 'pengumuman';
    title: string;
    description?: string;
    timestamp: string;
    userId?: number;
    userName?: string;
}

/**
 * GET /api/dashboard/activity
 * Get recent activity feed (scopes surat_undangan to own rows for non-privileged roles)
 */
dashboard.get('/activity', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    const limit = parseInt(c.req.query('limit') || '10', 10);
    const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? limit : 10, 1), 50);

    try {
        const db = c.env.DB;
        const allowAllSurat = canViewAllSuratActivity(user);
        const suratWhereClause = allowAllSurat ? '' : 'WHERE user_id = ?';

        const sql = `
      SELECT * FROM (
        SELECT 
          id,
          'kegiatan' as type,
          nama_kegiatan as title,
          tempat as description,
          tanggal as timestamp,
          NULL as user_id,
          NULL as user_name
        FROM kegiatan
        ORDER BY created_at DESC
        LIMIT 5
      )
      UNION ALL
      SELECT * FROM (
        SELECT 
          id,
          'materi' as type,
          judul as title,
          kategori as description,
          created_at as timestamp,
          uploaded_by as user_id,
          NULL as user_name
        FROM materi
        ORDER BY created_at DESC
        LIMIT 5
      )
      UNION ALL
      SELECT * FROM (
        SELECT 
          id,
          'surat' as type,
          jenis_kegiatan as title,
          tempat_kegiatan as description,
          created_at as timestamp,
          user_id,
          NULL as user_name
        FROM surat_undangan
        ${suratWhereClause}
        ORDER BY created_at DESC
        LIMIT 5
      )
      UNION ALL
      SELECT * FROM (
        SELECT 
          id,
          'forum' as type,
          judul as title,
          kategori as description,
          created_at as timestamp,
          user_id,
          NULL as user_name
        FROM forum_threads
        ORDER BY created_at DESC
        LIMIT 5
      )
      UNION ALL
      SELECT * FROM (
        SELECT 
          id,
          'pengumuman' as type,
          judul as title,
          kategori as description,
          created_at as timestamp,
          NULL as user_id,
          NULL as user_name
        FROM pengumuman
        ORDER BY created_at DESC
        LIMIT 5
      )
      ORDER BY timestamp DESC
      LIMIT ?
    `;

        const results = allowAllSurat
            ? await db.prepare(sql).bind(safeLimit).all()
            : await db.prepare(sql).bind(Number(user.id), safeLimit).all();

        const activities: ActivityItem[] = (results.results || []).map((row: any) => ({
            id: row.id,
            type: row.type,
            title: row.title,
            description: row.description,
            timestamp: row.timestamp,
            userId: row.user_id,
            userName: row.user_name,
        }));

        logger.info('Dashboard activity fetched', { userId: user.id, count: activities.length });
        return successResponse(c, activities);
    } catch (error: any) {
        logger.error('Failed to fetch dashboard activity', error);
        return Errors.internal(c);
    }
});

// ============================================
// Upcoming Events
// ============================================

interface UpcomingEvent {
    id: number;
    nama: string;
    tanggal: string;
    waktu?: string;
    tempat?: string;
    daysUntil: number;
}

/**
 * GET /api/dashboard/upcoming
 * Get upcoming events/kegiatan
 */
dashboard.get('/upcoming', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const db = c.env.DB;

        const results = await db.prepare(`
      SELECT 
        id,
        nama_kegiatan as nama,
        tanggal,
        waktu_mulai as waktu,
        tempat,
        JULIANDAY(tanggal) - JULIANDAY(DATE('now', '+7 hours')) as days_until
      FROM kegiatan
      WHERE DATE(tanggal) >= DATE('now', '+7 hours')
      ORDER BY tanggal ASC
      LIMIT 10
    `).all();

        const events: UpcomingEvent[] = (results.results || []).map((row: any) => ({
            id: row.id,
            nama: row.nama,
            tanggal: row.tanggal,
            waktu: row.waktu,
            tempat: row.tempat,
            daysUntil: Math.ceil(row.days_until || 0),
        }));

        logger.info('Dashboard upcoming events fetched', { userId: user.id, count: events.length });
        return successResponse(c, events);
    } catch (error: any) {
        logger.error('Failed to fetch upcoming events', error);
        return Errors.internal(c);
    }
});

// ============================================
// Member Statistics (Admin Only)
// ============================================

interface MemberStats {
    total: number;
    admins: number;
    activeThisMonth: number;
    newThisMonth: number;
    bySchool: { sekolah: string; count: number }[];
}

/**
 * GET /api/dashboard/members
 * Get member statistics (admin/operator only)
 */
dashboard.get('/members', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        const queryAdminCount = async () => {
            try {
                return await db.prepare(`
          SELECT COUNT(*) as count FROM users
          WHERE COALESCE(role_extended, role_label, role) IN ('admin', 'super_admin')
            AND ${ACTIVE_APPROVED_USER_SQL}
        `).first();
            } catch {
                return await db.prepare(`
          SELECT COUNT(*) as count FROM users
          WHERE COALESCE(role_label, role) IN ('admin', 'super_admin')
            AND ${ACTIVE_APPROVED_USER_SQL}
        `).first();
            }
        };

        const queryActiveThisMonthWib = async (): Promise<number> => {
            try {
                const row: any = await db.prepare(`
          SELECT COUNT(DISTINCT active_uid) AS count
          FROM (
            SELECT id AS active_uid FROM users
            WHERE ${ACTIVE_APPROVED_USER_SQL}
              AND last_login_at IS NOT NULL
              AND strftime('%Y-%m', last_login_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
            UNION
            SELECT a.user_id AS active_uid FROM audit_logs a
            INNER JOIN users u ON u.id = a.user_id
            WHERE a.user_id IS NOT NULL
              AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND strftime('%Y-%m', a.created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
            UNION
            SELECT g.user_id AS active_uid FROM ai_generation_logs g
            INNER JOIN users u ON u.id = g.user_id
            WHERE g.user_id IS NOT NULL
              AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND strftime('%Y-%m', g.created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
            UNION
            SELECT s.user_id AS active_uid FROM sessions s
            INNER JOIN users u ON u.id = s.user_id
            WHERE (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND strftime('%Y-%m', s.created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
          )
        `).first();
                return Number(row?.count || 0);
            } catch {
                const fallbackRow: any = await db.prepare(`
          SELECT COUNT(DISTINCT active_uid) AS count
          FROM (
            SELECT a.user_id AS active_uid FROM audit_logs a
            INNER JOIN users u ON u.id = a.user_id
            WHERE a.user_id IS NOT NULL
              AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND strftime('%Y-%m', a.created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
            UNION
            SELECT s.user_id AS active_uid FROM sessions s
            INNER JOIN users u ON u.id = s.user_id
            WHERE (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND strftime('%Y-%m', s.created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
          )
        `).first().catch(() => ({ count: 0 }));
                return Number(fallbackRow?.count || 0);
            }
        };

        const [totalResult, adminResult, activeThisMonthCount, newResult, bySchoolResult] = await Promise.all([
            db.prepare(`SELECT COUNT(*) as count FROM users WHERE ${ACTIVE_APPROVED_USER_SQL}`).first(),
            queryAdminCount(),
            queryActiveThisMonthWib(),
            db.prepare(`
        SELECT COUNT(*) as count FROM users 
        WHERE ${ACTIVE_APPROVED_USER_SQL}
          AND strftime('%Y-%m', created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours')
      `).first(),
            db.prepare(`
        SELECT MIN(TRIM(sekolah)) as sekolah, COUNT(*) as count 
        FROM users 
        WHERE ${ACTIVE_APPROVED_USER_SQL}
          AND sekolah IS NOT NULL AND TRIM(sekolah) != ''
        GROUP BY LOWER(TRIM(sekolah))
        ORDER BY count DESC 
        LIMIT 10
      `).all(),
        ]);

        const stats: MemberStats = {
            total: Number((totalResult as any)?.count || 0),
            admins: Number((adminResult as any)?.count || 0),
            activeThisMonth: activeThisMonthCount,
            newThisMonth: Number((newResult as any)?.count || 0),
            bySchool: (bySchoolResult.results || []).map((row: any) => ({
                sekolah: row.sekolah || 'Tidak diketahui',
                count: Number(row.count || 0),
            })),
        };

        logger.info('Dashboard member stats fetched', { userId: user.id });
        return successResponse(c, stats);
    } catch (error: any) {
        logger.error('Failed to fetch member stats', error);
        return Errors.internal(c);
    }
});

// ============================================
// AI Usage Statistics (Admin Only)
// ============================================

interface AIUsageStats {
    totalGenerated: number;
    todayGenerated: number;
    monthGenerated: number;
    totalTokens: number;
    suratGenerated: number;
    prokerGenerated: number;
    byFeature: { feature_type: string; count: number; total_tokens: number }[];
    byProvider: { ai_provider: string; count: number; total_tokens: number }[];
    recentUsage: { date: string; count: number; total_tokens: number }[];
}

/**
 * GET /api/dashboard/ai-usage
 * Get actual AI usage statistics from ai_generation_logs (admin/operator only, WIB +7 hours)
 */
dashboard.get('/ai-usage', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        const queryAiTotals = async () => {
            try {
                return await db.prepare(`
          SELECT
            COUNT(*) as total_generated,
            COALESCE(SUM(total_tokens), 0) as total_tokens,
            COALESCE(SUM(CASE WHEN DATE(created_at, '+7 hours') = DATE('now', '+7 hours') THEN 1 ELSE 0 END), 0) as today_generated,
            COALESCE(SUM(CASE WHEN strftime('%Y-%m', created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours') THEN 1 ELSE 0 END), 0) as month_generated
          FROM ai_generation_logs
          WHERE ${SECTION_DEDUPE_SQL}
        `).first();
            } catch {
                return await db.prepare(`
          SELECT
            COUNT(*) as total_generated,
            0 as total_tokens,
            COALESCE(SUM(CASE WHEN DATE(created_at, '+7 hours') = DATE('now', '+7 hours') THEN 1 ELSE 0 END), 0) as today_generated,
            COALESCE(SUM(CASE WHEN strftime('%Y-%m', created_at, '+7 hours') = strftime('%Y-%m', 'now', '+7 hours') THEN 1 ELSE 0 END), 0) as month_generated
          FROM ai_generation_logs
          WHERE ${SECTION_DEDUPE_SQL}
        `).first();
            }
        };

        const queryByFeature = async () => {
            try {
                return await db.prepare(`
          SELECT feature_type, COUNT(*) as count, COALESCE(SUM(total_tokens), 0) as total_tokens
          FROM ai_generation_logs
          WHERE ${SECTION_DEDUPE_SQL}
          GROUP BY feature_type
          ORDER BY count DESC
        `).all();
            } catch {
                return await db.prepare(`
          SELECT feature_type, COUNT(*) as count, 0 as total_tokens
          FROM ai_generation_logs
          WHERE ${SECTION_DEDUPE_SQL}
          GROUP BY feature_type
          ORDER BY count DESC
        `).all();
            }
        };

        const queryByProvider = async () => {
            try {
                return await db.prepare(`
          SELECT COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown') as ai_provider, COUNT(*) as count, COALESCE(SUM(total_tokens), 0) as total_tokens
          FROM ai_generation_logs
          WHERE ${SECTION_DEDUPE_SQL}
          GROUP BY COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown')
          ORDER BY count DESC
        `).all();
            } catch {
                return await db.prepare(`
          SELECT COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown') as ai_provider, COUNT(*) as count, 0 as total_tokens
          FROM ai_generation_logs
          WHERE ${SECTION_DEDUPE_SQL}
          GROUP BY COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown')
          ORDER BY count DESC
        `).all();
            }
        };

        const queryRecentUsage = async () => {
            try {
                return await db.prepare(`
          SELECT DATE(created_at, '+7 hours') as date, COUNT(*) as count, COALESCE(SUM(total_tokens), 0) as total_tokens
          FROM ai_generation_logs
          WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-30 days')
            AND ${SECTION_DEDUPE_SQL}
          GROUP BY DATE(created_at, '+7 hours')
          ORDER BY date DESC
          LIMIT 30
        `).all();
            } catch {
                return await db.prepare(`
          SELECT DATE(created_at, '+7 hours') as date, COUNT(*) as count, 0 as total_tokens
          FROM ai_generation_logs
          WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-30 days')
            AND ${SECTION_DEDUPE_SQL}
          GROUP BY DATE(created_at, '+7 hours')
          ORDER BY date DESC
          LIMIT 30
        `).all();
            }
        };

        const [aiTotals, byFeatureRes, byProviderRes, recentUsageRes, suratResult, prokerResult] = await Promise.all([
            queryAiTotals(),
            queryByFeature(),
            queryByProvider(),
            queryRecentUsage(),
            db.prepare('SELECT COUNT(*) as count FROM surat_undangan').first(),
            db.prepare('SELECT COUNT(*) as count FROM program_kerja').first(),
        ]);

        const stats: AIUsageStats = {
            totalGenerated: Number((aiTotals as any)?.total_generated || 0),
            todayGenerated: Number((aiTotals as any)?.today_generated || 0),
            monthGenerated: Number((aiTotals as any)?.month_generated || 0),
            totalTokens: Number((aiTotals as any)?.total_tokens || 0),
            suratGenerated: Number((suratResult as any)?.count || 0),
            prokerGenerated: Number((prokerResult as any)?.count || 0),
            byFeature: (byFeatureRes.results || []).map((row: any) => ({
                feature_type: String(row.feature_type || 'OTHER'),
                count: Number(row.count || 0),
                total_tokens: Number(row.total_tokens || 0),
            })),
            byProvider: (byProviderRes.results || []).map((row: any) => ({
                ai_provider: String(row.ai_provider || 'unknown'),
                count: Number(row.count || 0),
                total_tokens: Number(row.total_tokens || 0),
            })),
            recentUsage: (recentUsageRes.results || []).map((row: any) => ({
                date: String(row.date || ''),
                count: Number(row.count || 0),
                total_tokens: Number(row.total_tokens || 0),
            })),
        };

        logger.info('Dashboard AI usage stats fetched', { userId: user.id });
        return successResponse(c, stats);
    } catch (error: any) {
        logger.error('Failed to fetch AI usage stats', error);
        return Errors.internal(c);
    }
});

// ============================================
// System Health (Admin Only)
// ============================================

/**
 * GET /api/dashboard/health
 * Get system health status (admin/operator only)
 */
dashboard.get('/health', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        // Test database connectivity & latency
        const dbStart = Date.now();
        const dbTest = await db.prepare('SELECT 1 as test').first();
        const dbLatencyMs = Date.now() - dbStart;
        const dbHealthy = (dbTest as any)?.test === 1;

        // Check active configured providers in ai_providers table (primary source of truth)
        let activeProviders = 0;
        let configuredProviders = 0;
        let textProviders = 0;
        let imageProviders = 0;

        try {
            const provRow: any = await db.prepare(`
        SELECT
          COUNT(*) AS active_count,
          COALESCE(SUM(CASE WHEN (api_type = 'custom_proxy' AND TRIM(COALESCE(base_url, '')) <> '')
                              OR (api_key IS NOT NULL AND TRIM(api_key) NOT IN ('', '[]')) THEN 1 ELSE 0 END), 0) AS configured_count,
          COALESCE(SUM(CASE WHEN COALESCE(capability, 'text') != 'image'
                              AND ((api_type = 'custom_proxy' AND TRIM(COALESCE(base_url, '')) <> '')
                                OR (api_key IS NOT NULL AND TRIM(api_key) NOT IN ('', '[]'))) THEN 1 ELSE 0 END), 0) AS text_configured_count,
          COALESCE(SUM(CASE WHEN COALESCE(capability, 'text') = 'image'
                              AND ((api_type = 'custom_proxy' AND TRIM(COALESCE(base_url, '')) <> '')
                                OR (api_key IS NOT NULL AND TRIM(api_key) NOT IN ('', '[]'))) THEN 1 ELSE 0 END), 0) AS image_configured_count
        FROM ai_providers
        WHERE is_active = 1
      `).first();
            activeProviders = Number(provRow?.active_count || 0);
            configuredProviders = Number(provRow?.configured_count || 0);
            textProviders = Number(provRow?.text_configured_count || 0);
            imageProviders = Number(provRow?.image_configured_count || 0);
        } catch {
            const fallbackRow: any = await db.prepare(`
        SELECT
          COUNT(*) AS active_count,
          COALESCE(SUM(CASE WHEN (api_type = 'custom_proxy' AND TRIM(COALESCE(base_url, '')) <> '')
                              OR (api_key IS NOT NULL AND TRIM(api_key) NOT IN ('', '[]')) THEN 1 ELSE 0 END), 0) AS configured_count
        FROM ai_providers
        WHERE is_active = 1
      `).first().catch(() => ({ active_count: 0, configured_count: 0 }));
            activeProviders = Number(fallbackRow?.active_count || 0);
            configuredProviders = Number(fallbackRow?.configured_count || 0);
            textProviders = configuredProviders;
        }

        // Legacy settings fallback only if no configured provider exists in ai_providers
        let hasLegacyKey = false;
        if (configuredProviders === 0) {
            const legacyRow: any = await db.prepare(`
        SELECT COUNT(*) as cnt FROM settings
        WHERE key IN ('mistral_api_key', 'gemini_api_key', 'z_ai_api_key', 'bedrock_api_key', 'vertex_api_key')
          AND TRIM(COALESCE(value, '')) != ''
      `).first().catch(() => ({ cnt: 0 }));
            hasLegacyKey = Number(legacyRow?.cnt || 0) > 0;
        }

        const aiConfigured = configuredProviders > 0 || hasLegacyKey;

        const health = {
            status: dbHealthy ? 'healthy' : 'degraded',
            timestamp: new Date().toISOString(),
            services: {
                database: {
                    status: dbHealthy ? 'up' : 'down',
                    latency: dbLatencyMs,
                },
                ai: {
                    status: aiConfigured ? 'configured' : 'not_configured',
                    hasApiKey: aiConfigured,
                    activeProviders,
                    configuredProviders,
                    textProviders,
                    imageProviders,
                },
            },
            version: APP_VERSION,
        };

        logger.info('Dashboard health check', { userId: user.id, status: health.status });
        return successResponse(c, health);
    } catch (error: any) {
        logger.error('Health check failed', error);
        return successResponse(c, {
            status: 'error',
            timestamp: new Date().toISOString(),
            version: APP_VERSION,
            error: 'Health check failed',
        });
    }
});

// ============================================
// Trend Statistics for Charts (Admin Only)
// ============================================

/**
 * GET /api/dashboard/trends
 * Get trend data for charts (admin/operator only, standardized to WIB +7 hours)
 */
dashboard.get('/trends', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;
        const period = c.req.query('period') || 'weekly'; // weekly or monthly

        let dateFormat: string;
        let daysBack: number;

        if (period === 'monthly') {
            dateFormat = '%Y-%m';
            daysBack = 365;
        } else {
            dateFormat = '%Y-%W';
            daysBack = 90;
        }

        // Get various trend data uniformly bucketed in WIB (+7 hours)
        const [
            userTrend,
            kegiatanTrend,
            absensiTrend,
            suratTrend,
            materiTrend,
            forumTrend,
            aiTrend
        ] = await Promise.all([
            // User registrations (approved & active)
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM users
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                  AND ${ACTIVE_APPROVED_USER_SQL}
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Kegiatan created
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM kegiatan
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Absensi check-ins
            db.prepare(`
                SELECT strftime('${dateFormat}', waktu_checkin, '+7 hours') as period, COUNT(*) as count
                FROM absensi
                WHERE DATE(waktu_checkin, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Surat generated
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM surat_undangan
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Materi uploaded
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM materi
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Forum posts
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM forum_threads
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // AI generations (deduplicating multi-chapter program sections)
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM ai_generation_logs
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                  AND ${SECTION_DEDUPE_SQL}
                GROUP BY period
                ORDER BY period ASC
            `).all().catch(() => ({ results: [] })),
        ]);

        const formatTrend = (results: any) => {
            return (results.results || []).map((r: any) => ({
                period: r.period,
                count: Number(r.count || 0)
            }));
        };

        const trends = {
            period,
            timezone: 'WIB',
            users: formatTrend(userTrend),
            kegiatan: formatTrend(kegiatanTrend),
            absensi: formatTrend(absensiTrend),
            surat: formatTrend(suratTrend),
            materi: formatTrend(materiTrend),
            forum: formatTrend(forumTrend),
            ai: formatTrend(aiTrend),
        };

        logger.info('Dashboard trends fetched', { userId: user.id, period });
        return successResponse(c, trends);
    } catch (error: any) {
        logger.error('Failed to fetch trends', error);
        return Errors.internal(c);
    }
});

/**
 * GET /api/dashboard/summary
 * Get comprehensive summary for admin dashboard (standardized to WIB +7 hours)
 */
dashboard.get('/summary', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        const [
            usersStats,
            kegiatanStats,
            suratStats,
            totalMateri,
            totalForum,
            todayAbsensi,
            recentAudit
        ] = await Promise.all([
            db.prepare(`
                SELECT
                    COUNT(*) as total,
                    COALESCE(SUM(CASE WHEN DATE(created_at, '+7 hours') > DATE('now', '+7 hours', '-7 days') THEN 1 ELSE 0 END), 0) as this_week,
                    COALESCE(SUM(CASE WHEN DATE(created_at, '+7 hours') > DATE('now', '+7 hours', '-14 days') AND DATE(created_at, '+7 hours') <= DATE('now', '+7 hours', '-7 days') THEN 1 ELSE 0 END), 0) as last_week
                FROM users
                WHERE ${ACTIVE_APPROVED_USER_SQL}
            `).first(),
            db.prepare(`
                SELECT
                    COUNT(*) as total,
                    COALESCE(SUM(CASE WHEN DATE(tanggal) >= DATE('now', '+7 hours', '-7 days') THEN 1 ELSE 0 END), 0) as this_week
                FROM kegiatan
            `).first(),
            db.prepare(`
                SELECT
                    COUNT(*) as total,
                    COALESCE(SUM(CASE WHEN DATE(created_at, '+7 hours') > DATE('now', '+7 hours', '-7 days') THEN 1 ELSE 0 END), 0) as this_week,
                    COALESCE(SUM(CASE WHEN DATE(created_at, '+7 hours') > DATE('now', '+7 hours', '-14 days') AND DATE(created_at, '+7 hours') <= DATE('now', '+7 hours', '-7 days') THEN 1 ELSE 0 END), 0) as last_week
                FROM surat_undangan
            `).first(),
            db.prepare('SELECT COUNT(*) as count FROM materi').first(),
            db.prepare('SELECT COUNT(*) as count FROM forum_threads').first(),
            db.prepare(`
                SELECT COUNT(*) as count FROM absensi
                WHERE DATE(waktu_checkin, '+7 hours') = DATE('now', '+7 hours')
            `).first(),
            db.prepare(`
                SELECT COUNT(*) as count FROM audit_logs
                WHERE DATE(created_at, '+7 hours') = DATE('now', '+7 hours')
            `).first(),
        ]);

        const calcChange = (current: number, previous: number) => {
            if (previous === 0) return current > 0 ? 100 : 0;
            return Math.round(((current - previous) / previous) * 100);
        };

        const totalUsersCount = Number((usersStats as any)?.total) || 0;
        const thisWeekUsersCount = Number((usersStats as any)?.this_week) || 0;
        const lastWeekUsersCount = Number((usersStats as any)?.last_week) || 0;
        const totalSuratCount = Number((suratStats as any)?.total) || 0;
        const thisWeekSuratCount = Number((suratStats as any)?.this_week) || 0;
        const lastWeekSuratCount = Number((suratStats as any)?.last_week) || 0;

        const summary = {
            timezone: 'WIB',
            totals: {
                users: totalUsersCount,
                kegiatan: Number((kegiatanStats as any)?.total) || 0,
                surat: totalSuratCount,
                materi: Number((totalMateri as any)?.count) || 0,
                forum: Number((totalForum as any)?.count) || 0,
            },
            today: {
                absensi: Number((todayAbsensi as any)?.count) || 0,
                auditLogs: Number((recentAudit as any)?.count) || 0,
            },
            thisWeek: {
                kegiatan: Number((kegiatanStats as any)?.this_week) || 0,
                newUsers: thisWeekUsersCount,
                newSurat: thisWeekSuratCount,
            },
            changes: {
                users: calcChange(thisWeekUsersCount, lastWeekUsersCount),
                surat: calcChange(thisWeekSuratCount, lastWeekSuratCount),
            },
            timestamp: new Date().toISOString(),
        };

        logger.info('Dashboard summary fetched', { userId: user.id });
        return successResponse(c, summary);
    } catch (error: any) {
        logger.error('Failed to fetch summary', error);
        return Errors.internal(c);
    }
});

export default dashboard;
