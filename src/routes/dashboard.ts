/**
 * Dashboard Analytics Routes
 * Provides statistics and overview data for the dashboard
 */

import { Hono } from 'hono';
import { getCurrentUser } from '../lib/auth';
import { successResponse, Errors, ErrorCodes, errorResponse } from '../lib/response';
import { logger } from '../lib/logger';

// Types
interface DashboardEnv {
    DB: D1Database;
}

const dashboard = new Hono<{ Bindings: DashboardEnv }>();

function canAccessAdminInsights(user: any) {
    return !!user && (user.role === 'super_admin' || user.role === 'admin' || user.role === 'operator');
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
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const db = c.env.DB;

        // Run all queries in parallel
        const [
            anggotaResult,
            kegiatanResult,
            materiResult,
            suratResult,
            forumResult,
        ] = await Promise.all([
            db.prepare('SELECT COUNT(*) as count FROM users').first(),
            db.prepare(`
        SELECT COUNT(*) as count FROM kegiatan 
        WHERE DATE(tanggal) >= DATE('now', '-7 days')
      `).first(),
            db.prepare('SELECT COUNT(*) as count FROM materi').first(),
            db.prepare('SELECT COUNT(*) as count FROM surat_undangan').first(),
            db.prepare(`
        SELECT COUNT(*) as count FROM forum_threads 
        WHERE DATE(created_at) >= DATE('now', '-30 days')
      `).first(),
        ]);

        const stats: QuickStats = {
            totalAnggota: (anggotaResult as any)?.count || 0,
            kegiatanBerjalan: (kegiatanResult as any)?.count || 0,
            materiTersedia: (materiResult as any)?.count || 0,
            suratDibuat: (suratResult as any)?.count || 0,
            forumAktif: (forumResult as any)?.count || 0,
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
 * Get recent activity feed
 */
dashboard.get('/activity', async (c) => {
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    const limit = parseInt(c.req.query('limit') || '10');
    const safeLimit = Math.min(Math.max(limit, 1), 50);

    try {
        const db = c.env.DB;

        // Get recent items from multiple tables using UNION
        const results = await db.prepare(`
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
    `).bind(safeLimit).all();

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
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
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
 * Get member statistics (admin only)
 */
dashboard.get('/members', async (c) => {
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        const [totalResult, adminResult, newResult, bySchoolResult] = await Promise.all([
            db.prepare('SELECT COUNT(*) as count FROM users WHERE is_active = 1 OR is_active IS NULL').first(),
            db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND (role_label IS NULL OR role_label IN ('admin', 'super_admin')) AND (is_active = 1 OR is_active IS NULL)").first(),
            db.prepare(`
        SELECT COUNT(*) as count FROM users 
        WHERE (is_active = 1 OR is_active IS NULL)
          AND created_at >= datetime('now', '-30 days')
      `).first(),
            db.prepare(`
        SELECT MIN(TRIM(sekolah)) as sekolah, COUNT(*) as count 
        FROM users 
        WHERE (is_active = 1 OR is_active IS NULL)
          AND sekolah IS NOT NULL AND TRIM(sekolah) != ''
        GROUP BY LOWER(TRIM(sekolah))
        ORDER BY count DESC 
        LIMIT 10
      `).all(),
        ]);

        const stats: MemberStats = {
            total: (totalResult as any)?.count || 0,
            admins: (adminResult as any)?.count || 0,
            activeThisMonth: 0, // Would need session tracking for this
            newThisMonth: (newResult as any)?.count || 0,
            bySchool: (bySchoolResult.results || []).map((row: any) => ({
                sekolah: row.sekolah || 'Tidak diketahui',
                count: row.count,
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
    suratGenerated: number;
    prokerGenerated: number;
    totalGenerated: number;
    recentUsage: { date: string; count: number }[];
}

/**
 * GET /api/dashboard/ai-usage
 * Get AI usage statistics (admin only)
 */
dashboard.get('/ai-usage', async (c) => {
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        const [suratResult, prokerResult, recentUsageResult] = await Promise.all([
            db.prepare('SELECT COUNT(*) as count FROM surat_undangan').first(),
            db.prepare('SELECT COUNT(*) as count FROM program_kerja').first(),
            db.prepare(`
        SELECT DATE(created_at) as date, COUNT(*) as count
        FROM surat_undangan
        WHERE DATE(created_at) >= DATE('now', '-30 days')
        GROUP BY DATE(created_at)
        ORDER BY date DESC
        LIMIT 30
      `).all(),
        ]);

        const suratCount = (suratResult as any)?.count || 0;
        const prokerCount = (prokerResult as any)?.count || 0;

        const stats: AIUsageStats = {
            suratGenerated: suratCount,
            prokerGenerated: prokerCount,
            totalGenerated: suratCount + prokerCount,
            recentUsage: (recentUsageResult.results || []).map((row: any) => ({
                date: row.date,
                count: row.count,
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
 * Get system health status (admin only)
 */
dashboard.get('/health', async (c) => {
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
    const user = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!canAccessAdminInsights(user)) {
        return Errors.forbidden(c);
    }

    try {
        const db = c.env.DB;

        // Test database connectivity
        const dbTest = await db.prepare('SELECT 1 as test').first();
        const dbHealthy = (dbTest as any)?.test === 1;

        // Check for API key
        const settings = await db.prepare(`
      SELECT * FROM settings WHERE key = 'mistral_api_key'
    `).first();
        const hasApiKey = !!(settings as any)?.value;

        const health = {
            status: dbHealthy ? 'healthy' : 'degraded',
            timestamp: new Date().toISOString(),
            services: {
                database: {
                    status: dbHealthy ? 'up' : 'down',
                    latency: null, // Would need timing
                },
                ai: {
                    status: hasApiKey ? 'configured' : 'not_configured',
                    hasApiKey,
                },
            },
            version: '1.0.0',
        };

        logger.info('Dashboard health check', { userId: user.id, status: health.status });
        return successResponse(c, health);
    } catch (error: any) {
        logger.error('Health check failed', error);
        return successResponse(c, {
            status: 'error',
            timestamp: new Date().toISOString(),
            error: 'Health check failed',
        });
    }
});

// ============================================
// Trend Statistics for Charts (Admin Only)
// ============================================

interface TrendData {
    label: string;
    value: number;
}

/**
 * GET /api/dashboard/trends
 * Get trend data for charts (admin only)
 */
dashboard.get('/trends', async (c) => {
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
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

        // Get various trend data
        const [
            userTrend,
            kegiatanTrend,
            absensiTrend,
            suratTrend,
            materiTrend,
            forumTrend,
            aiTrend
        ] = await Promise.all([
            // User registrations
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at) as period, COUNT(*) as count
                FROM users
                WHERE DATE(created_at) >= DATE('now', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Kegiatan created
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at) as period, COUNT(*) as count
                FROM kegiatan
                WHERE DATE(created_at) >= DATE('now', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Absensi check-ins
            db.prepare(`
                SELECT strftime('${dateFormat}', waktu_checkin) as period, COUNT(*) as count
                FROM absensi
                WHERE DATE(waktu_checkin) >= DATE('now', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Surat generated
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at) as period, COUNT(*) as count
                FROM surat_undangan
                WHERE DATE(created_at) >= DATE('now', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Materi uploaded
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at) as period, COUNT(*) as count
                FROM materi
                WHERE DATE(created_at) >= DATE('now', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // Forum posts
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at) as period, COUNT(*) as count
                FROM forum_threads
                WHERE DATE(created_at) >= DATE('now', '-${daysBack} days')
                GROUP BY period
                ORDER BY period ASC
            `).all(),

            // AI generations (deduplicating multi-chapter program sections)
            db.prepare(`
                SELECT strftime('${dateFormat}', created_at, '+7 hours') as period, COUNT(*) as count
                FROM ai_generation_logs
                WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${daysBack} days')
                  AND NOT (feature_type = 'PROGRAM_SEKOLAH_SECTION' AND COALESCE(mata_pelajaran, '') NOT LIKE '%_bab1')
                GROUP BY period
                ORDER BY period ASC
            `).all().catch(() => ({ results: [] })),
        ]);

        const formatTrend = (results: any) => {
            return (results.results || []).map((r: any) => ({
                period: r.period,
                count: r.count
            }));
        };

        const trends = {
            period,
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
 * Get comprehensive summary for admin dashboard
 */
dashboard.get('/summary', async (c) => {
    const sessionId = c.req.header('Cookie')?.match(/session=([^;]+)/)?.[1];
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
                    SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) as this_week,
                    SUM(CASE WHEN created_at >= datetime('now', '-14 days') AND created_at < datetime('now', '-7 days') THEN 1 ELSE 0 END) as last_week
                FROM users
            `).first(),
            db.prepare(`
                SELECT
                    COUNT(*) as total,
                    SUM(CASE WHEN tanggal >= date('now', '-7 days') THEN 1 ELSE 0 END) as this_week
                FROM kegiatan
            `).first(),
            db.prepare(`
                SELECT
                    COUNT(*) as total,
                    SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) as this_week,
                    SUM(CASE WHEN created_at >= datetime('now', '-14 days') AND created_at < datetime('now', '-7 days') THEN 1 ELSE 0 END) as last_week
                FROM surat_undangan
            `).first(),
            db.prepare('SELECT COUNT(*) as count FROM materi').first(),
            db.prepare('SELECT COUNT(*) as count FROM forum_threads').first(),
            db.prepare(`
                SELECT COUNT(*) as count FROM absensi
                WHERE waktu_checkin >= datetime('now', 'start of day')
            `).first(),
            db.prepare(`
                SELECT COUNT(*) as count FROM audit_logs
                WHERE created_at >= datetime('now', 'start of day')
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
