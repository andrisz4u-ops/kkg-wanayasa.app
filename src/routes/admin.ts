import { Hono } from 'hono';
import { getOrganizationSettings, isPurwakarta } from '../lib/organization';
import { getCurrentUser, getCookie, hashPassword } from '../lib/auth';
import { encrypt, decrypt, isEncrypted, EncryptionError } from '../lib/crypto';
import { successResponse, Errors } from '../lib/response';
import { createAuditLog, buildAuditStatement } from '../lib/audit';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import { validate, createUserAdminSchema, updateUserAdminSchema, updateRoleSchema, resetPasswordSchema, updateSettingsSchema, listUsersQuerySchema, bulkApproveSchema } from '../lib/validation';
import { isSafeLogoOrKopUrl } from '../lib/url-safety';
import { validateUpload } from '../lib/file-ownership';
import { querySchoolAiAnalytics } from '../lib/school-analytics';
import { requireStrictAdmin, writeRateLimit, bulkRateLimit } from './admin/shared';
import adminAuditLogsRoutes from './admin/audit-logs';
import adminAiProvidersRoutes from './admin/ai-providers';
import adminCpReferenceRoutes from './admin/cp-reference';
import adminEnterpriseOpsRoutes from './admin/enterprise-ops';

import type { DashboardStats } from '../types';
import type { AppBindings, AppVariables } from '../types/env';

const admin = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

const ADMIN_PANEL_ROLES = ['super_admin', 'admin', 'operator'] as const;

function mapUserRoleColumns(r: string): {
  dbRole: 'admin' | 'user';
  roleLabel: 'admin' | 'operator' | 'user';
  roleExtended: string;
} {
  const dbRole = (r === 'admin' || r === 'super_admin') ? 'admin' : 'user';
  const roleLabel = (['admin', 'operator', 'user'].includes(r)
    ? r
    : (r === 'super_admin' ? 'admin' : 'user')) as 'admin' | 'operator' | 'user';
  return { dbRole, roleLabel, roleExtended: r };
}

// Middleware: Check admin panel access role
const requireAdminPanelAccess = async (c: any, next: () => Promise<void>) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  if (!ADMIN_PANEL_ROLES.includes(user.role)) {
    return Errors.forbidden(c, 'Halaman ini hanya untuk admin atau operator');
  }

  c.set('user', user);
  await next();
};

// Apply admin-panel access check to all routes
admin.use('/*', requireAdminPanelAccess);

// Apply rate limiting (stricter for admin)
admin.use('/*', rateLimitMiddleware({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 100,    // 100 requests per minute for admin
  keyPrefix: 'admin'
}));

// Even stricter for user creation
const userCreateRateLimit = rateLimitMiddleware({
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: 20,          // 20 new users per hour
  keyPrefix: 'admin-create-user'
});




// Dashboard stats with enhanced analytics
admin.get('/dashboard', async (c) => {
  try {
    const period = c.req.query('period') || '30'; // days
    const periodDays = Math.min(365, Math.max(1, parseInt(period) || 30));
    const db = c.env.DB;
    const activeApprovedSql = '(is_active = 1 OR is_active IS NULL) AND is_approved = 1';

    const queryActiveUsersTodayWib = async (): Promise<number> => {
      try {
        const row: any = await db.prepare(`
          SELECT COUNT(DISTINCT uid) as cnt FROM (
            SELECT a.user_id AS uid
            FROM audit_logs a
            INNER JOIN users u ON u.id = a.user_id
            WHERE a.user_id IS NOT NULL
              AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND DATE(a.created_at, '+7 hours') = DATE('now', '+7 hours')
            UNION
            SELECT g.user_id AS uid
            FROM ai_generation_logs g
            INNER JOIN users u ON u.id = g.user_id
            WHERE g.user_id IS NOT NULL
              AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND DATE(g.created_at, '+7 hours') = DATE('now', '+7 hours')
            UNION
            SELECT ab.user_id AS uid
            FROM absensi ab
            INNER JOIN users u ON u.id = ab.user_id
            WHERE ab.user_id IS NOT NULL
              AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND DATE(ab.waktu_checkin, '+7 hours') = DATE('now', '+7 hours')
            UNION
            SELECT u.id AS uid
            FROM users u
            WHERE (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
              AND u.last_login_at IS NOT NULL
              AND DATE(u.last_login_at, '+7 hours') = DATE('now', '+7 hours')
          )
        `).first();
        return Number(row?.cnt || 0);
      } catch {
        const fallbackRow: any = await db.prepare(`
          SELECT COUNT(DISTINCT a.user_id) as cnt
          FROM audit_logs a
          INNER JOIN users u ON u.id = a.user_id
          WHERE a.user_id IS NOT NULL
            AND (u.is_active = 1 OR u.is_active IS NULL) AND u.is_approved = 1
            AND DATE(a.created_at, '+7 hours') = DATE('now', '+7 hours')
        `).first().catch(() => ({ cnt: 0 }));
        return Number(fallbackRow?.cnt || 0);
      }
    };

    const queryErrorLogs24h = async () => {
      const [auditErrRow, aiFailoverRow, aiFailedJobsRow] = await Promise.all([
        db.prepare(`
          SELECT COUNT(*) as cnt FROM audit_logs
          WHERE datetime(created_at) >= datetime('now', '-24 hours')
            AND (
              UPPER(action) LIKE '%ERROR%'
              OR UPPER(action) LIKE '%FAIL%'
              OR LOWER(COALESCE(details, '')) LIKE '%"status":"failed"%'
            )
        `).first().catch(() => ({ cnt: 0 })),
        db.prepare(`
          SELECT COUNT(*) as cnt FROM ai_generation_logs
          WHERE datetime(created_at) >= datetime('now', '-24 hours')
            AND (
              (failover_from IS NOT NULL AND TRIM(failover_from) != '')
              OR UPPER(COALESCE(ai_provider, '')) LIKE '%ERROR%'
              OR UPPER(COALESCE(ai_provider, '')) LIKE '%FAIL%'
            )
        `).first().catch(() => ({ cnt: 0 })),
        db.prepare(`
          SELECT COUNT(*) as cnt FROM ai_generation_jobs
          WHERE state = 'failed'
            AND datetime(created_at) >= datetime('now', '-24 hours')
        `).first().catch(() => ({ cnt: 0 })),
      ]) as any[];

      const auditErrors = Number(auditErrRow?.cnt || 0);
      const aiFailovers = Number(aiFailoverRow?.cnt || 0);
      const aiFailedJobs = Number(aiFailedJobsRow?.cnt || 0);
      return {
        total: auditErrors + aiFailovers + aiFailedJobs,
        breakdown: {
          audit_errors: auditErrors,
          ai_failovers: aiFailovers,
          ai_failed_jobs: aiFailedJobs,
        },
      };
    };

    const [
      guru, surat, proker, kegiatan, materi, pengumuman, threads,
      newUsersInPeriod, activeUsersTodayCount, errorLogs24h, userGrowth, topUsers
    ] = await Promise.all([
      // Basic counts (only active & approved users)
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE ${activeApprovedSql}`).first(),
      db.prepare('SELECT COUNT(*) as cnt FROM surat_undangan').first(),
      db.prepare('SELECT COUNT(*) as cnt FROM program_kerja').first(),
      db.prepare('SELECT COUNT(*) as cnt FROM kegiatan').first(),
      db.prepare('SELECT COUNT(*) as cnt FROM materi').first(),
      db.prepare('SELECT COUNT(*) as cnt FROM pengumuman').first(),
      db.prepare('SELECT COUNT(*) as cnt FROM forum_threads').first(),

      // Enhanced analytics aligned with selected periodDays in WIB (+7 hours)
      db.prepare(`
        SELECT COUNT(*) as cnt FROM users
        WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${periodDays} days')
          AND ${activeApprovedSql}
      `).first(),

      queryActiveUsersTodayWib(),

      queryErrorLogs24h(),

      db.prepare(`
        SELECT DATE(created_at, '+7 hours') as date, COUNT(*) as count
        FROM users
        WHERE DATE(created_at, '+7 hours') >= DATE('now', '+7 hours', '-${periodDays} days')
          AND ${activeApprovedSql}
        GROUP BY DATE(created_at, '+7 hours')
        ORDER BY date
      `).all(),

      db.prepare(`
        SELECT u.nama, COUNT(a.id) as activity_count
        FROM users u
        INNER JOIN audit_logs a ON u.id = a.user_id
        WHERE DATE(a.created_at, '+7 hours') >= DATE('now', '+7 hours', '-${periodDays} days')
          AND (u.is_active = 1 OR u.is_active IS NULL)
          AND u.is_approved = 1
        GROUP BY u.id
        ORDER BY activity_count DESC
        LIMIT 5
      `).all()
    ]) as any[];

    const stats: DashboardStats & { analytics: any } = {
      total_guru: Number(guru?.cnt || 0),
      total_surat: Number(surat?.cnt || 0),
      total_proker: Number(proker?.cnt || 0),
      total_kegiatan: Number(kegiatan?.cnt || 0),
      total_materi: Number(materi?.cnt || 0),
      total_pengumuman: Number(pengumuman?.cnt || 0),
      total_threads: Number(threads?.cnt || 0),
      analytics: {
        new_users_this_month: Number(newUsersInPeriod?.cnt || 0),
        active_users_today: activeUsersTodayCount,
        error_logs_24h: errorLogs24h.total,
        error_breakdown_24h: errorLogs24h.breakdown,
        user_growth: userGrowth.results || [],
        top_active_users: topUsers.results || [],
        period_days: periodDays,
        timezone: 'WIB',
      }
    };

    return successResponse(c, stats);
  } catch (e: any) {
    console.error('Get dashboard error:', e);
    return Errors.internal(c);
  }
});

// GET /api/admin/analytics/schools — Leaderboard & monthly analytics per school (shared 6-module engine)
admin.get('/analytics/schools', async (c) => {
  try {
    const requestedMonth = c.req.query('month');
    const result = await querySchoolAiAnalytics(c.env.DB, requestedMonth);
    if (result.invalidMonth) {
      return Errors.validation(c, 'Format bulan tidak valid (gunakan YYYY-MM atau all)');
    }
    return successResponse(c, result.data);
  } catch (e: any) {
    console.error('Get school analytics error:', e);
    return Errors.internal(c);
  }
});

// Get settings
admin.get('/settings', requireStrictAdmin, async (c) => {
  try {
    // Get all relevant settings
    const settingsKeys = [
      'mistral_api_key', 'z_ai_api_key', 'gemini_api_key', 'bedrock_api_key', 'vertex_api_key', 'vertex_project_id', 'vultr_api_key', 'nama_ketua', 'tahun_ajaran', 'alamat_sekretariat',
      // New KKG Profile fields
      'nama_kkg', 'gugus', 'kode_surat_kkg', 'kecamatan', 'kabupaten', 'provinsi', 'kode_pos',
      'email_kkg', 'telepon_kkg', 'website_kkg',
      'logo_url', 'kop_surat_url',
      'nama_ketua', 'nip_ketua', 'nama_sekretaris', 'nama_bendahara',
      'pengawas_nama', 'pengawas_nip', 'pengawas_instansi', 'kutipan_pengawas', 'kutipan_ketua',
      'hero_title', 'hero_deskripsi', 'visi', 'misi',
      'struktur_organisasi', 'visi_misi',
      'npsn_sekolah_induk', 'nama_sekolah_induk',
      'theme_color'
    ];

    const placeholders = settingsKeys.map(() => '?').join(',');
    const result = await c.env.DB.prepare(
      `SELECT key, value FROM settings WHERE key IN (${placeholders})`
    ).bind(...settingsKeys).all();

    const settings: any = {};
    result.results?.forEach((row: any) => {
      settings[row.key] = row.value;
    });

    // Decrypt (if encrypted) then mask legacy API keys for display security
    const secretSettingKeys = ['mistral_api_key', 'z_ai_api_key', 'gemini_api_key', 'bedrock_api_key', 'vertex_api_key', 'vultr_api_key'];
    for (const sk of secretSettingKeys) {
      if (settings[sk]) {
        let plain = String(settings[sk]);
        if (isEncrypted(plain)) {
          try {
            plain = await decrypt(plain, c.env);
          } catch {
            settings[sk] = '****';
            continue;
          }
        }
        settings[sk] = plain.length > 8
          ? plain.substring(0, 4) + '****' + plain.substring(plain.length - 4)
          : '****';
      }
    }

    return successResponse(c, { ...settings, ...await getOrganizationSettings(c.env.DB) });
  } catch (e: any) {
    console.error('Get settings error:', e);
    return Errors.internal(c);
  }
});

// Update settings with Zod validation
admin.put('/settings', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const body = await c.req.json();
    const currentUser: any = c.get('user');

    // Validate input with Zod
    const validation = validate(updateSettingsSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const validatedData = validation.data;

    if (!isSafeLogoOrKopUrl(validatedData.logo_url) || !isSafeLogoOrKopUrl(validatedData.kop_surat_url)) {
      return Errors.validation(c, 'URL logo atau kop surat tidak valid');
    }

    // All updatable settings
    const allowedKeys = [
      'app_name', 'app_url', 'jenjang', 'region_profile', 'muatan_lokal_list',
      'nama_ketua', 'nip_ketua', 'tahun_ajaran', 'alamat_sekretariat',
      'nama_kkg', 'nama_organisasi', 'gugus', 'kode_surat_kkg', 'kecamatan', 'kabupaten', 'provinsi', 'kode_pos',
      'email_kkg', 'telepon_kkg', 'website_kkg',
      'logo_url', 'kop_surat_url',
      'nama_sekretaris', 'nama_bendahara',
      'struktur_organisasi', 'visi_misi',
      'npsn_sekolah_induk', 'nama_sekolah_induk',
      // Landing page customization
      'hero_title', 'hero_deskripsi', 'visi', 'misi',
      'pengawas_nama', 'pengawas_nip', 'pengawas_instansi', 'kutipan_pengawas', 'kutipan_ketua',
      'theme_color'
    ];

    const updates: { key: string; value: string }[] = [];

    // Collect all valid updates
    for (const key of allowedKeys) {
      if (validatedData[key as keyof typeof validatedData] !== undefined) {
        updates.push({ key, value: String(validatedData[key as keyof typeof validatedData] || '') });
      }
    }

    if (validatedData.kabupaten !== undefined && validatedData.region_profile === undefined) {
      const inferredRegion = isPurwakarta(validatedData.kabupaten) ? 'purwakarta' : 'custom';
      updates.push({ key: 'region_profile', value: inferredRegion });
    }

    // Handle legacy API keys separately (encrypt at rest with AES-GCM; ignore masked placeholders; explicit '' clears stored key)
    const legacyApiKeyFields = ['mistral_api_key', 'z_ai_api_key', 'gemini_api_key', 'bedrock_api_key', 'vertex_api_key', 'vultr_api_key'] as const;
    for (const k of legacyApiKeyFields) {
      const val = validatedData[k];
      if (val && !val.includes('****')) {
        const encryptedVal = isEncrypted(val) ? val : await encrypt(val, c.env);
        updates.push({ key: k, value: encryptedVal });
      } else if (val === '') {
        updates.push({ key: k, value: '' });
      }
    }

    if (validatedData.vertex_project_id) {
      updates.push({ key: 'vertex_project_id', value: validatedData.vertex_project_id });
    }

    const oldLogoRow: any = (validatedData.logo_url === '')
      ? await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'logo_url'").first().catch(() => null)
      : null;

    const statements = updates.map(({ key, value }) => c.env.DB.prepare(`
        INSERT INTO settings (key, value, updated_at) 
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = datetime('now')
      `).bind(key, value, value));

    // Audit log
    await c.env.DB.batch([...statements, buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'SETTINGS_UPDATE',
      details: { updated_keys: updates.map(u => u.key) },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent')
    })]);

    // Clean up orphaned R2 logo object when logo_url is explicitly cleared
    const prevLogoUrl = typeof oldLogoRow?.value === 'string' ? oldLogoRow.value.trim() : '';
    if (c.env.STORAGE && prevLogoUrl) {
      const r2Pub = String((c.env as any).R2_PUBLIC_URL || '').replace(/\/+$/, '');
      const key = prevLogoUrl.startsWith('/api/files/logos/')
        ? prevLogoUrl.slice('/api/files/'.length)
        : (r2Pub && prevLogoUrl.startsWith(`${r2Pub}/logos/`) ? prevLogoUrl.slice(r2Pub.length + 1) : null);
      if (key) await (c.env.STORAGE as R2Bucket).delete(key).catch(() => { });
    }

    return successResponse(c, null, 'Pengaturan berhasil disimpan');
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    console.error('Update settings error:', e);
    return Errors.internal(c);
  }
});

// Upload KKG Logo (with magic-bytes verification, rate limit, and orphan R2 cleanup)
admin.post('/settings/logo', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const contentType = c.req.header('Content-Type') || '';

    if (!contentType.includes('multipart/form-data')) {
      return Errors.validation(c, 'Content-Type harus multipart/form-data');
    }

    let file: File | undefined;
    try {
      const body = await c.req.parseBody();
      file = body['logo'] as File;
    } catch (e) {
      console.error('Body parsing error:', e);
      return Errors.validation(c, 'Gagal membaca file upload. Mungkin ukuran file terlalu besar.');
    }

    if (!file || typeof file === 'string') {
      return Errors.validation(c, 'File logo tidak valid');
    }

    // Validate MIME allowlist
    const allowedTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
    const normalizedMime = String(file.type || '').toLowerCase().split(';')[0].trim();
    if (!allowedTypes.includes(normalizedMime)) {
      return Errors.validation(c, 'Tipe file tidak didukung. Gunakan PNG, JPEG, GIF, atau WebP');
    }

    // Logos are limited to 2 MB.
    if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
      return Errors.validation(c, 'Ukuran file maksimal 2MB');
    }

    // Verify magic bytes & extension match declared MIME
    const bytes = new Uint8Array(await file.arrayBuffer());
    const uploadErr = validateUpload(file, bytes);
    if (uploadErr) {
      return Errors.validation(c, uploadErr);
    }

    const oldRow: any = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'logo_url'").first().catch(() => null);
    const oldLogoUrl = typeof oldRow?.value === 'string' ? oldRow.value : '';

    // Upload logo to Cloudflare R2
    const { uploadFile } = await import('../lib/storage');
    const verifiedFile = new File([bytes], file.name, { type: normalizedMime });
    const result = await uploadFile(c.env as any, verifiedFile, 'logos');

    if (result.error) {
      console.error('R2 upload error:', result.error);
      return Errors.internal(c, 'Gagal mengupload logo ke penyimpanan');
    }

    const logoUrl = result.url;

    await c.env.DB.batch([
      c.env.DB.prepare(`
        INSERT INTO settings (key, value, updated_at) 
        VALUES ('logo_url', ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = datetime('now')
      `).bind(logoUrl, logoUrl),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'SETTINGS_UPDATE',
        details: { action: 'upload_logo', file_name: file.name, storage: 'r2' },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    // Best-effort cleanup of replaced R2 logo object (supports both /api/files/ and R2_PUBLIC_URL)
    if (c.env.STORAGE && oldLogoUrl && oldLogoUrl !== logoUrl) {
      const r2Pub = String((c.env as any).R2_PUBLIC_URL || '').replace(/\/+$/, '');
      const oldKey = oldLogoUrl.startsWith('/api/files/logos/')
        ? oldLogoUrl.slice('/api/files/'.length)
        : (r2Pub && oldLogoUrl.startsWith(`${r2Pub}/logos/`) ? oldLogoUrl.slice(r2Pub.length + 1) : null);
      if (oldKey) await (c.env.STORAGE as R2Bucket).delete(oldKey).catch(() => { });
    }

    return successResponse(c, { logo_url: logoUrl }, 'Logo berhasil diupload');

  } catch (e: any) {
    console.error('Upload logo error:', e);
    return Errors.internal(c, 'Gagal mengupload logo');
  }
});

// Create new user (admin only) with Zod validation and rate limiting
admin.post('/users', requireStrictAdmin, userCreateRateLimit, async (c) => {
  try {
    const body = await c.req.json();
    const currentUser: any = c.get('user');

    // Validate input with Zod
    const validation = validate(createUserAdminSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data user tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { nama, email, password, role, sekolah, nip } = validation.data;
    if (role === 'super_admin' && currentUser.role !== 'super_admin') {
      return Errors.forbidden(c, 'Hanya super admin yang dapat membuat akun super admin');
    }
    const { dbRole, roleLabel, roleExtended } = mapUserRoleColumns(role);

    // Check if email exists
    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email.toLowerCase()).first();
    if (existing) {
      return Errors.conflict(c, 'Email sudah terdaftar');
    }

    const passwordHash = await hashPassword(password);

    let sekolahId: number | null = null;
    if (sekolah && sekolah.trim()) {
      const matchedSchool: any = await c.env.DB.prepare(
        'SELECT id FROM sekolah WHERE LOWER(TRIM(nama)) = LOWER(TRIM(?)) LIMIT 1'
      ).bind(sekolah.trim()).first().catch(() => null);
      if (matchedSchool?.id) sekolahId = Number(matchedSchool.id);
    }

    const mutation = c.env.DB.prepare(`
      INSERT INTO users (nama, email, password_hash, role, role_label, role_extended, sekolah, sekolah_id, nip, is_approved, approved_at, approved_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'), ?)
    `).bind(
      nama,
      email.toLowerCase(),
      passwordHash,
      dbRole,
      roleLabel,
      roleExtended,
      sekolah || null,
      sekolahId,
      nip || null,
      currentUser.id
    );

    // Audit log
    const [result] = await c.env.DB.batch([mutation, buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'USER_CREATE',
      entity_type: 'user',
      details: { name: nama, email, role },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent')
    }, { kind: 'user', key: email.toLowerCase() })]);

    return successResponse(c, { id: result.meta.last_row_id }, 'User berhasil dibuat', 201);
  } catch (e: any) {
    console.error('Create user error:', e);
    return Errors.internal(c);
  }
});

// Get all users with pagination and filtering
admin.get('/users', async (c) => {
  try {
    // Validate query parameters
    const queryParams = {
      search: c.req.query('search') || undefined,
      role: c.req.query('role') || undefined,
      page: c.req.query('page') || '1',
      limit: c.req.query('limit') || '20'
    };

    const validation = validate(listUsersQuerySchema, queryParams);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Parameter query tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { search, role, page, limit } = validation.data;
    const offset = (page - 1) * limit;

    // Build query dynamically
    let whereClause = '(is_active = 1 OR is_active IS NULL)';
    const params: any[] = [];
    const statusFilter = c.req.query('status');
    if (statusFilter === 'approved') {
      whereClause += ' AND is_approved = 1';
    } else if (statusFilter === 'pending') {
      whereClause += ' AND (is_approved = 0 OR is_approved IS NULL)';
    }

    if (search) {
      whereClause += ` AND (nama LIKE ? OR email LIKE ? OR nip LIKE ? OR sekolah LIKE ?)`;
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const buildRoleWhere = (withExtended: boolean) => {
      let w = whereClause;
      const p = [...params];
      if (role) {
        w += withExtended
          ? ` AND COALESCE(role_extended, role_label, role) = ?`
          : ` AND COALESCE(role_label, role) = ?`;
        p.push(role);
      }
      return { w, p };
    };

    const isMissingColumnErr = (err: any) => /no such column/i.test(String(err?.message || err || ''));

    // Get total count for pagination (safe fallback if role_extended column is absent)
    let useExtendedRole = true;
    let total = 0;
    try {
      const { w, p } = buildRoleWhere(true);
      const countResult = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM users WHERE ${w}`).bind(...p).first() as any;
      total = countResult?.cnt || 0;
    } catch (countErr: any) {
      if (!isMissingColumnErr(countErr)) throw countErr;
      useExtendedRole = false;
      const { w, p } = buildRoleWhere(false);
      const countResult = await c.env.DB.prepare(`SELECT COUNT(*) as cnt FROM users WHERE ${w}`).bind(...p).first() as any;
      total = countResult?.cnt || 0;
    }

    // Get users with pagination (with fallback if role_extended or last_login_at column doesn't exist yet)
    const selectUsers = async (withExtended: boolean, withLastLogin: boolean) => {
      const { w, p } = buildRoleWhere(withExtended);
      const roleExpr = withExtended ? 'COALESCE(role_extended, role_label, role)' : 'COALESCE(role_label, role)';
      const extCol = withExtended ? 'role_extended' : 'NULL as role_extended';
      const loginCol = withLastLogin ? 'last_login_at' : 'NULL as last_login_at';
      return c.env.DB.prepare(`
        SELECT id, nama, email,
               ${roleExpr} as role,
               ${roleExpr} as role_label,
               ${extCol},
               nip, sekolah, sekolah_id, mata_pelajaran, no_hp, is_approved, created_at, ${loginCol}
        FROM users
        WHERE ${w}
        ORDER BY nama ASC
        LIMIT ? OFFSET ?
      `).bind(...p, limit, offset).all();
    };

    let results: any;
    try {
      results = await selectUsers(useExtendedRole, true);
    } catch (dbErr: any) {
      const msg = String(dbErr?.message || '');
      if (msg.includes('role_extended')) {
        useExtendedRole = false;
        try {
          results = await selectUsers(false, true);
        } catch {
          results = await selectUsers(false, false);
        }
      } else {
        console.warn('Querying users with last_login_at failed, attempting auto-heal migration:', msg);
        try {
          await c.env.DB.prepare("ALTER TABLE users ADD COLUMN last_login_at DATETIME").run();
          results = await selectUsers(useExtendedRole, true);
        } catch {
          results = await selectUsers(useExtendedRole, false);
        }
      }
    }

    return successResponse(c, {
      users: results.results || [],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1
      }
    });
  } catch (e: any) {
    console.error('Get users error:', e);
    return Errors.internal(c);
  }
});

// Update user details with Zod validation
admin.put('/users/:id', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const currentUser: any = c.get('user');

    // Validate ID
    const idNum = parseInt(id);
    if (!id || isNaN(idNum) || idNum <= 0) {
      return Errors.validation(c, 'ID user tidak valid');
    }

    // Validate input with Zod
    const validation = validate(updateUserAdminSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data update tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { nama, sekolah, email, role, nip } = validation.data;

    // Check user exists
    const user: any = await c.env.DB.prepare(
      'SELECT id, role, role_label, role_extended, email FROM users WHERE id = ? AND (is_active = 1 OR is_active IS NULL)'
    ).bind(idNum).first();

    if (!user) {
      return Errors.notFound(c, 'User');
    }

    // Prevent privilege escalation or modifying super_admin by non-super_admin
    const currentEffectiveRole = user.role_extended || user.role_label || user.role;
    if ((currentEffectiveRole === 'super_admin' || role === 'super_admin') && currentUser.role !== 'super_admin') {
      return Errors.forbidden(c, 'Hanya super admin yang dapat mengelola role super admin');
    }
    // Prevent demoting last active admin/super_admin
    if ((currentEffectiveRole === 'admin' || currentEffectiveRole === 'super_admin') && role && role !== 'admin' && role !== 'super_admin') {
      const adminCount: any = await c.env.DB.prepare(
        "SELECT COUNT(*) as cnt FROM users WHERE COALESCE(role_extended, role_label, role) IN ('admin', 'super_admin') AND (is_active = 1 OR is_active IS NULL)"
      ).first();

      if (adminCount.cnt <= 1) {
        return Errors.validation(c, 'Tidak dapat mengubah role admin terakhir');
      }
    }

    // Validate email uniqueness
    if (email && email !== user.email) {
      const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ? AND id != ?').bind(email.toLowerCase(), idNum).first();
      if (existing) {
        return Errors.conflict(c, 'Email sudah digunakan user lain');
      }
    }

    const updates: any[] = [];
    let query = "UPDATE users SET updated_at = datetime('now')";

    if (nama !== undefined) { query += ', nama = ?'; updates.push(nama); }
    if (nip !== undefined) { query += ', nip = ?'; updates.push(nip || null); }

    // Allow clearing sekolah (if explicitly sent as null or empty string)
    if (sekolah !== undefined) {
      query += ', sekolah = ?';
      updates.push(sekolah || null);

      // Also resolve and set sekolah_id FK (case-insensitive)
      if (sekolah) {
        const matchedSchool: any = await c.env.DB.prepare(
          'SELECT id FROM sekolah WHERE LOWER(TRIM(nama)) = LOWER(TRIM(?)) LIMIT 1'
        ).bind(sekolah).first();
        query += ', sekolah_id = ?';
        updates.push(matchedSchool ? matchedSchool.id : null);
      } else {
        query += ', sekolah_id = NULL';
      }
    }

    if (email !== undefined) { query += ', email = ?'; updates.push(email.toLowerCase()); }
    if (role !== undefined) {
      const { dbRole, roleLabel, roleExtended } = mapUserRoleColumns(role);
      query += ', role = ?, role_label = ?, role_extended = ?';
      updates.push(dbRole, roleLabel, roleExtended);
    }

    query += ' WHERE id = ?';
    updates.push(idNum);

    await c.env.DB.batch([c.env.DB.prepare(query).bind(...updates), buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: role === undefined ? 'USER_PROFILE_UPDATE' : 'USER_ROLE_CHANGE',
      entity_type: 'user',
      entity_id: idNum,
      details: { updated_user_id: idNum, updates: { nama, sekolah, email, role } },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent')
    })]);

    return successResponse(c, null, 'Data user berhasil diperbarui');
  } catch (e: any) {
    console.error('Update user error:', e);
    // Return explicit error for constraint violations if missed
    if (e.message && e.message.includes('UNIQUE constraint failed')) {
      return Errors.conflict(c, 'Email sudah terdaftar');
    }
    return Errors.internal(c);
  }
});

// Update user role only (supports all 7 extended roles safely across 0001/0011/0045 constraints)
admin.put('/users/:id/role', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const currentUser: any = c.get('user');

    const idNum = parseInt(id);
    if (!id || isNaN(idNum) || idNum <= 0) {
      return Errors.validation(c, 'ID user tidak valid');
    }

    const validation = validate(updateRoleSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Role tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { role } = validation.data;

    const user: any = await c.env.DB.prepare(
      'SELECT id, role, role_label, role_extended, email FROM users WHERE id = ? AND (is_active = 1 OR is_active IS NULL)'
    ).bind(idNum).first();

    if (!user) {
      return Errors.notFound(c, 'User');
    }

    const currentEffectiveRole = user.role_extended || user.role_label || user.role;
    if ((currentEffectiveRole === 'super_admin' || role === 'super_admin') && currentUser.role !== 'super_admin') {
      return Errors.forbidden(c, 'Hanya super admin yang dapat mengelola role super admin');
    }

    if ((currentEffectiveRole === 'admin' || currentEffectiveRole === 'super_admin') && role !== 'admin' && role !== 'super_admin') {
      const adminCount: any = await c.env.DB.prepare(
        "SELECT COUNT(*) as cnt FROM users WHERE COALESCE(role_extended, role_label, role) IN ('admin', 'super_admin') AND (is_active = 1 OR is_active IS NULL)"
      ).first();

      if (adminCount.cnt <= 1) {
        return Errors.validation(c, 'Tidak dapat mengubah role admin terakhir');
      }
    }

    const { dbRole, roleLabel, roleExtended } = mapUserRoleColumns(role);

    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE users SET role = ?, role_label = ?, role_extended = ?, updated_at = datetime('now') WHERE id = ?"
      ).bind(dbRole, roleLabel, roleExtended, idNum),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'USER_ROLE_CHANGE',
        entity_type: 'user',
        entity_id: idNum,
        details: { updated_user_id: idNum, previous_role: currentEffectiveRole, new_role: role },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, { id: idNum, role, role_label: role, role_extended: role }, 'Role user berhasil diperbarui');
  } catch (e: any) {
    console.error('Update user role error:', e);
    return Errors.internal(c);
  }
});

// Reset user password with Zod validation
admin.post('/users/:id/reset-password', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();

    // Validate ID
    const idNum = parseInt(id);
    if (!id || isNaN(idNum) || idNum <= 0) {
      return Errors.validation(c, 'ID user tidak valid');
    }

    // Validate input with Zod
    const validation = validate(resetPasswordSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Password tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { new_password } = validation.data;

    // Check user exists
    const currentUser: any = c.get('user');
    const user: any = await c.env.DB.prepare(
      'SELECT id, role, role_label, role_extended FROM users WHERE id = ? AND (is_active = 1 OR is_active IS NULL)'
    ).bind(idNum).first();

    if (!user) {
      return Errors.notFound(c, 'User');
    }

    const targetRole = user.role_extended || user.role_label || user.role;
    if (targetRole === 'super_admin' && currentUser?.role !== 'super_admin') {
      return Errors.forbidden(c, 'Hanya super admin yang dapat mereset password super admin');
    }

    // Hash and update password
    const newHash = await hashPassword(new_password);
    await c.env.DB.batch([c.env.DB.prepare(`
      UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?
    `).bind(newHash, idNum),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(idNum),
    buildAuditStatement(c.env.DB, { user_id: c.get('user').id, action: 'USER_PASSWORD_RESET', entity_type: 'user', entity_id: idNum })]);

    return successResponse(c, null, 'Password berhasil direset');
  } catch (e: any) {
    console.error('Reset password error:', e);
    return Errors.internal(c);
  }
});

// Delete user (with safeguards)
admin.delete('/users/:id', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const id = c.req.param('id');
    const currentUser = c.get('user');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID user tidak valid');
    }

    // Prevent self-deletion
    if (Number(id) === currentUser.id) {
      return Errors.validation(c, 'Anda tidak dapat menghapus akun sendiri');
    }

    const user: any = await c.env.DB.prepare(
      'SELECT id, role, role_label, role_extended FROM users WHERE id = ? AND (is_active = 1 OR is_active IS NULL)'
    ).bind(id).first();

    if (!user) {
      return Errors.notFound(c, 'User');
    }

    // Prevent non-super_admin from deleting super_admin
    const effectiveRole = user.role_extended || user.role_label || user.role;
    if (effectiveRole === 'super_admin' && currentUser.role !== 'super_admin') {
      return Errors.forbidden(c, 'Hanya super admin yang dapat menghapus akun super admin');
    }

    // Prevent deleting last active admin/super_admin
    if (effectiveRole === 'admin' || effectiveRole === 'super_admin') {
      const adminCount: any = await c.env.DB.prepare(
        "SELECT COUNT(*) as cnt FROM users WHERE COALESCE(role_extended, role_label, role) IN ('admin', 'super_admin') AND (is_active = 1 OR is_active IS NULL)"
      ).first();

      if (adminCount.cnt <= 1) {
        return Errors.validation(c, 'Tidak dapat menghapus admin terakhir');
      }
    }

    // Soft-delete active user and immediately revoke all active sessions to preserve FK document history
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET is_active = 0, updated_at = datetime('now') WHERE id = ?").bind(Number(id)),
      c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(Number(id)),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'USER_DELETE',
        entity_type: 'user',
        entity_id: Number(id),
        details: { deleted_user_id: Number(id), soft_delete: true },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, null, 'User berhasil dinonaktifkan dan sesi dicabut');
  } catch (e: any) {
    console.error('Delete user error:', e);
    return Errors.internal(c);
  }
});

// ============================================
// User Approval System
// ============================================

// Get pending users (active accounts only)
admin.get('/users/pending', async (c) => {
  try {
    const results = await c.env.DB.prepare(`
      SELECT id, nama, email, nip, sekolah, COALESCE(role_extended, role_label, role) as role, COALESCE(role_extended, role_label, role) as role_label, created_at
      FROM users
      WHERE (is_approved = 0 OR is_approved IS NULL)
        AND (is_active = 1 OR is_active IS NULL)
      ORDER BY created_at DESC
    `).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get pending users error:', e);
    return Errors.internal(c);
  }
});

// Approve user
admin.post('/users/:id/approve', writeRateLimit, async (c) => {
  try {
    const id = c.req.param('id');
    const currentUser: any = c.get('user');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID user tidak valid');
    }

    // Check if active user exists and is pending
    const user: any = await c.env.DB.prepare(
      'SELECT id, nama, email, is_approved FROM users WHERE id = ? AND (is_active = 1 OR is_active IS NULL)'
    ).bind(id).first();

    if (!user) {
      return Errors.notFound(c, 'User');
    }

    if (user.is_approved === 1) {
      return Errors.validation(c, 'User sudah disetujui sebelumnya');
    }

    // Approve user and log atomically
    await c.env.DB.batch([
      c.env.DB.prepare(`
        UPDATE users 
        SET is_approved = 1, approved_at = datetime('now'), approved_by = ?
        WHERE id = ?
      `).bind(currentUser.id, Number(id)),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'USER_APPROVE',
        entity_type: 'user',
        entity_id: Number(id),
        details: { approved_user: user.nama, email: user.email },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, { approved: true }, `User ${user.nama} berhasil disetujui`);
  } catch (e: any) {
    console.error('Approve user error:', e);
    return Errors.internal(c);
  }
});

// Reject pending user registration (strictly limited to unapproved non-privileged users)
admin.post('/users/:id/reject', writeRateLimit, async (c) => {
  try {
    const id = c.req.param('id');
    const body: any = await c.req.json().catch(() => ({}));
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    const currentUser: any = c.get('user');

    const idNum = parseInt(id, 10);
    if (!id || isNaN(idNum) || idNum <= 0) {
      return Errors.validation(c, 'ID user tidak valid');
    }

    if (idNum === Number(currentUser.id)) {
      return Errors.forbidden(c, 'Anda tidak dapat menolak akun sendiri');
    }

    // Check if user exists and inspect role + approval state
    const user: any = await c.env.DB.prepare(
      'SELECT id, nama, email, role, role_label, role_extended, is_approved FROM users WHERE id = ?'
    ).bind(idNum).first();

    if (!user) {
      return Errors.notFound(c, 'User');
    }

    const targetRole = user.role_extended || user.role_label || user.role;
    if (['admin', 'super_admin', 'operator'].includes(targetRole)) {
      return Errors.forbidden(c, 'Tidak dapat menolak akun admin atau operator');
    }

    if (Number(user.is_approved) === 1) {
      return Errors.validation(c, 'User sudah disetujui dan aktif. Gunakan fitur hapus user oleh admin.');
    }

    // Delete only pending registration atomically with audit log
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM users WHERE id = ? AND (is_approved = 0 OR is_approved IS NULL)').bind(idNum),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'USER_REJECT',
        entity_type: 'user',
        entity_id: idNum,
        details: { rejected_user: user.nama, email: user.email, reason },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, { rejected: true }, `User ${user.nama} berhasil ditolak`);
  } catch (e: any) {
    console.error('Reject user error:', e);
    return Errors.internal(c);
  }
});

// Bulk approve users with Zod validation and rate limiting
admin.post('/users/bulk-approve', bulkRateLimit, async (c) => {
  try {
    const body = await c.req.json();
    const currentUser: any = c.get('user');

    // Validate input with Zod
    const validation = validate(bulkApproveSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Daftar user ID tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const uniqueIds = Array.from(new Set(validation.data.user_ids));
    const placeholders = uniqueIds.map(() => '?').join(',');

    const [updateResult] = await c.env.DB.batch([
      c.env.DB.prepare(`
        UPDATE users
        SET is_approved = 1, approved_at = datetime('now'), approved_by = ?
        WHERE id IN (${placeholders}) AND (is_approved = 0 OR is_approved IS NULL) AND (is_active = 1 OR is_active IS NULL)
      `).bind(currentUser.id, ...uniqueIds),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'USER_BULK_APPROVE',
        details: { requested_count: uniqueIds.length, user_ids: uniqueIds },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    const approved = Number((updateResult as any)?.meta?.changes ?? 0);
    return successResponse(c, { approved }, `${approved} user berhasil disetujui`);
  } catch (e: any) {
    console.error('Bulk approve error:', e);
    return Errors.internal(c);
  }
});

// Bulk reject pending users (strictly unapproved non-privileged users, atomic with audit log)
admin.post('/users/bulk-reject', bulkRateLimit, async (c) => {
  try {
    const body: any = await c.req.json().catch(() => ({}));
    const currentUser: any = c.get('user');

    const validation = validate(bulkApproveSchema, { user_ids: body?.user_ids });
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Daftar user ID tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    const uniqueIds = Array.from(new Set(validation.data.user_ids)).filter((uid) => uid !== Number(currentUser.id));
    if (uniqueIds.length === 0) {
      return Errors.validation(c, 'Tidak ada user valid yang dapat ditolak');
    }

    const placeholders = uniqueIds.map(() => '?').join(',');
    const [deleteResult] = await c.env.DB.batch([
      c.env.DB.prepare(`
        DELETE FROM users
        WHERE id IN (${placeholders})
          AND (is_approved = 0 OR is_approved IS NULL)
          AND COALESCE(role_extended, role_label, role) NOT IN ('admin', 'super_admin', 'operator')
      `).bind(...uniqueIds),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser.id,
        action: 'USER_BULK_REJECT',
        details: { requested_ids: uniqueIds, reason },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    const rejected = Number((deleteResult as any)?.meta?.changes ?? 0);
    return successResponse(c, { rejected }, `${rejected} pendaftar berhasil ditolak`);
  } catch (e: any) {
    console.error('Bulk reject error:', e);
    return Errors.internal(c);
  }
});

// Get user approval stats (active accounts only, WIB daily window)
admin.get('/users/approval-stats', async (c) => {
  try {
    const stats = await c.env.DB.prepare(`
      SELECT 
        COUNT(*) as total_users,
        SUM(CASE WHEN is_approved = 1 THEN 1 ELSE 0 END) as approved,
        SUM(CASE WHEN is_approved = 0 OR is_approved IS NULL THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN DATE(created_at, '+7 hours') = DATE('now', '+7 hours') THEN 1 ELSE 0 END) as registered_today
      FROM users
      WHERE is_active = 1 OR is_active IS NULL
    `).first();

    return successResponse(c, stats);
  } catch (e: any) {
    console.error('Get approval stats error:', e);
    return Errors.internal(c);
  }
});

// ============================================
// Modular Admin Sub-Routers (Audit Logs, AI Providers, CP Reference, Enterprise FinOps/R2/Backup)
// ============================================
admin.route('/', adminAuditLogsRoutes);
admin.route('/', adminAiProvidersRoutes);
admin.route('/', adminCpReferenceRoutes);
admin.route('/', adminEnterpriseOpsRoutes);

export default admin;
