import { Hono } from 'hono';
import { getOrganizationSettings, isPurwakarta } from '../lib/organization';
import { getCurrentUser, getCookie, hashPassword } from '../lib/auth';
import { encrypt, decrypt, isEncrypted, EncryptionError } from '../lib/crypto';
import { successResponse, Errors } from '../lib/response';
import {
  createAuditLog,
  buildAuditStatement,
  getAuditLogs,
  getAuditActionTypes,
  getAuditEntityTypes,
  getAuditStats,
  cleanOldAuditLogs,
  formatAuditAction
} from '../lib/audit';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import { validate, createUserAdminSchema, updateUserAdminSchema, updateRoleSchema, resetPasswordSchema, updateSettingsSchema, listUsersQuerySchema, auditLogsQuerySchema, bulkApproveSchema, cleanupLogsSchema, createAiProviderSchema, updateAiProviderSchema } from '../lib/validation';
import { AIService, parseKeyPool } from '../services/ai';
import { generateModelScopeImageFromEndpoint, isModelScopeImageProvider } from '../services/unsplash';
import { requireAIAdmission } from '../lib/ai-admission';
import { validateOutboundAiUrl, isSafeLogoOrKopUrl, fetchNoRedirect } from '../lib/url-safety';
import { validateUpload } from '../lib/file-ownership';
import { cpData, cpElementsData, seedDefaultCPToDatabase, CP_DUPLICATE_ALIAS_KEYS } from '../lib/cp-data';
import { querySchoolAiAnalytics } from '../lib/school-analytics';
import { getAiFinopsSummary, listSchoolAiQuotas, upsertSchoolAiQuota } from '../lib/ai-finops';
import { getAssessmentStorageSummary, migrateLegacyAssessmentBlobsToR2, sweepOrphanAssessmentAssets } from '../lib/assessment-asset-gc';
import { createR2GovernanceSnapshot, listBackupRuns } from '../lib/backup-snapshot';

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

const requireStrictAdmin = async (c: any, next: () => Promise<void>) => {
  const currentUser: any = c.get('user');

  if (!currentUser || (currentUser.role !== 'admin' && currentUser.role !== 'super_admin')) {
    return Errors.forbidden(c, 'Aksi ini hanya dapat dilakukan oleh admin');
  }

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

// Stricter rate limiting for write operations
const writeRateLimit = rateLimitMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'admin-write'
});

// Even stricter for user creation
const userCreateRateLimit = rateLimitMiddleware({
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: 20,          // 20 new users per hour
  keyPrefix: 'admin-create-user'
});

// Bulk operation rate limit
const bulkRateLimit = rateLimitMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'admin-bulk'
});




// Dashboard stats with enhanced analytics
admin.get('/dashboard', async (c) => {
  try {
    const period = c.req.query('period') || '30'; // days
    const periodDays = Math.min(365, Math.max(1, parseInt(period) || 30));

    const [
      guru, surat, proker, kegiatan, materi, pengumuman, threads,
      newUsersInPeriod, activeUsersToday, errorLogs24h, userGrowth, topUsers
    ] = await Promise.all([
      // Basic counts
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM users WHERE is_active = 1 OR is_active IS NULL').first(),
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM surat_undangan').first(),
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM program_kerja').first(),
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM kegiatan').first(),
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM materi').first(),
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM pengumuman').first(),
      c.env.DB.prepare('SELECT COUNT(*) as cnt FROM forum_threads').first(),

      // Enhanced analytics aligned with selected periodDays
      c.env.DB.prepare(`
        SELECT COUNT(*) as cnt FROM users 
        WHERE created_at >= datetime('now', '-${periodDays} days')
        AND (is_active = 1 OR is_active IS NULL)
      `).first(),

      c.env.DB.prepare(`
        SELECT COUNT(DISTINCT user_id) as cnt FROM audit_logs 
        WHERE created_at >= datetime('now', '-24 hours')
        AND DATE(created_at, '+7 hours') = DATE('now', '+7 hours')
        AND action = 'USER_LOGIN'
      `).first(),

      c.env.DB.prepare(`
        SELECT COUNT(*) as cnt FROM audit_logs
        WHERE created_at >= datetime('now', '-24 hours')
        AND (action LIKE '%ERROR%' OR action LIKE '%FAIL%')
      `).first(),

      c.env.DB.prepare(`
        SELECT DATE(created_at, '+7 hours') as date, COUNT(*) as count 
        FROM users 
        WHERE created_at >= datetime('now', '-${periodDays} days')
        AND (is_active = 1 OR is_active IS NULL)
        GROUP BY DATE(created_at, '+7 hours')
        ORDER BY date
      `).all(),

      c.env.DB.prepare(`
        SELECT u.nama, COUNT(a.id) as activity_count
        FROM users u
        LEFT JOIN audit_logs a ON u.id = a.user_id
        WHERE a.created_at >= datetime('now', '-${periodDays} days')
        GROUP BY u.id
        ORDER BY activity_count DESC
        LIMIT 5
      `).all()
    ]) as any[];

    const stats: DashboardStats & { analytics: any } = {
      total_guru: guru?.cnt || 0,
      total_surat: surat?.cnt || 0,
      total_proker: proker?.cnt || 0,
      total_kegiatan: kegiatan?.cnt || 0,
      total_materi: materi?.cnt || 0,
      total_pengumuman: pengumuman?.cnt || 0,
      total_threads: threads?.cnt || 0,
      analytics: {
        new_users_this_month: newUsersInPeriod?.cnt || 0,
        active_users_today: activeUsersToday?.cnt || 0,
        error_logs_24h: errorLogs24h?.cnt || 0,
        user_growth: userGrowth.results || [],
        top_active_users: topUsers.results || [],
        period_days: periodDays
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

    // Handle legacy API keys separately (encrypt at rest with AES-GCM; ignore masked placeholders)
    const legacyApiKeyFields = ['mistral_api_key', 'z_ai_api_key', 'gemini_api_key', 'bedrock_api_key', 'vertex_api_key', 'vultr_api_key'] as const;
    for (const k of legacyApiKeyFields) {
      const val = validatedData[k];
      if (val && !val.includes('****')) {
        const encryptedVal = isEncrypted(val) ? val : await encrypt(val, c.env);
        updates.push({ key: k, value: encryptedVal });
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
// Audit Log Endpoints
// ============================================

// Get audit logs with filtering and Zod validation
admin.get('/logs', requireStrictAdmin, async (c) => {
  try {
    // Validate query parameters
    const queryParams = {
      user_id: c.req.query('user_id') || undefined,
      action: c.req.query('action') || undefined,
      entity_type: c.req.query('entity_type') || undefined,
      start_date: c.req.query('start_date') || undefined,
      end_date: c.req.query('end_date') || undefined,
      search: c.req.query('search') || undefined,
      page: c.req.query('page') || '1',
      limit: c.req.query('limit') || '50'
    };

    const validation = validate(auditLogsQuerySchema, queryParams);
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

    const { user_id, action, entity_type, start_date, end_date, search, page, limit } = validation.data;
    const offset = (page - 1) * limit;

    const { logs, total } = await getAuditLogs(c.env.DB, {
      userId: user_id,
      action: action,
      entityType: entity_type,
      startDate: start_date,
      endDate: end_date,
      search: search,
      limit,
      offset
    });

    return successResponse(c, {
      logs,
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
    console.error('Get audit logs error:', e);
    return Errors.internal(c);
  }
});

// Get audit log statistics
admin.get('/logs/stats', requireStrictAdmin, async (c) => {
  try {
    const stats = await getAuditStats(c.env.DB);
    return successResponse(c, stats);
  } catch (e: any) {
    console.error('Get audit stats error:', e);
    return Errors.internal(c);
  }
});

// Get available action types for filtering
admin.get('/logs/actions', requireStrictAdmin, async (c) => {
  try {
    const actions = await getAuditActionTypes(c.env.DB);
    return successResponse(c, actions.map(action => ({
      value: action,
      label: formatAuditAction(action)
    })));
  } catch (e: any) {
    console.error('Get audit actions error:', e);
    return Errors.internal(c);
  }
});

// Get available entity types for filtering
admin.get('/logs/entities', requireStrictAdmin, async (c) => {
  try {
    const entities = await getAuditEntityTypes(c.env.DB);
    return successResponse(c, entities);
  } catch (e: any) {
    console.error('Get audit entities error:', e);
    return Errors.internal(c);
  }
});

// Clean old audit logs (retention) with Zod validation
admin.post('/logs/cleanup', requireStrictAdmin, bulkRateLimit, async (c) => {
  try {
    const body = await c.req.json();

    // Validate input with Zod
    const validation = validate(cleanupLogsSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Parameter cleanup tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { days_to_keep } = validation.data;
    const deleted = await cleanOldAuditLogs(c.env.DB, days_to_keep);

    const currentUser: any = c.get('user');
    await createAuditLog(c.env.DB, {
      user_id: currentUser.id,
      action: 'LOGS_CLEANUP',
      entity_type: 'audit_logs',
      details: { action: 'cleanup_audit_logs', days_to_keep, deleted_count: deleted },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent')
    });

    return successResponse(c, { deleted }, `${deleted} log lama berhasil dihapus`);
  } catch (e: any) {
    console.error('Cleanup audit logs error:', e);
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
// AI Provider Management (with Multi-Key Pooling & Encryption)
// ============================================

const providerWriteLimit = rateLimitMiddleware({ windowMs: 60 * 1000, maxRequests: 30, keyPrefix: 'admin-ai' });

function maskApiKey(key: string): string {
  if (!key || key.length === 0) return '';
  if (key.length <= 8) return '****';
  return key.substring(0, 4) + '****' + key.substring(key.length - 4);
}

function maskApiKeyPool(rawKey: string | null | undefined): { masked: string; key_count: number } {
  if (!rawKey || rawKey.length === 0) return { masked: '', key_count: 0 };
  let keys: string[] = [];
  try {
    if (rawKey.startsWith('[') && rawKey.endsWith(']')) {
      const parsed = JSON.parse(rawKey);
      if (Array.isArray(parsed)) keys = parsed.map(k => String(k).trim()).filter(Boolean);
    }
  } catch { }
  if (keys.length === 0) {
    keys = rawKey.split(/[\r\n]+/).map(k => k.trim()).filter(Boolean);
  }
  if (keys.length === 0) return { masked: '', key_count: 0 };

  const maskedLines = keys.map(k => maskApiKey(k));
  return {
    masked: maskedLines.join('\n'),
    key_count: keys.length
  };
}

// GET /admin/ai-providers — List all providers (Strict Admin only)
admin.get('/ai-providers', requireStrictAdmin, async (c) => {
  try {
    const result = await c.env.DB.prepare(
      'SELECT * FROM ai_providers ORDER BY priority ASC, id ASC'
    ).all();

    const providers = await Promise.all((result.results || []).map(async (row: any) => {
      let rawKey = row.api_key || '';
      if (rawKey && isEncrypted(rawKey)) {
        rawKey = await decrypt(rawKey, c.env);
      }
      const pool = maskApiKeyPool(rawKey);
      return {
        ...row,
        api_key: pool.masked,
        key_count: pool.key_count,
      };
    }));

    return successResponse(c, providers);
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    console.error('List AI providers error:', e);
    return Errors.internal(c);
  }
});

// POST /admin/ai-providers — Create new provider (with Multi-Key Pooling & AES-GCM encryption)
admin.post('/ai-providers', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const body = await c.req.json();
    const validation = validate(createAiProviderSchema, body);
    if (!validation.success) {
      return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Data tidak valid', details: validation.errors } }, 400);
    }

    const d = validation.data;

    if (d.base_url && d.api_type !== 'gemini_sdk') {
      const urlCheck = validateOutboundAiUrl(d.base_url, c.env as any);
      if (!urlCheck.ok) {
        return c.json({ success: false, error: { code: 'INVALID_URL', message: urlCheck.reason } }, 400);
      }
    }

    // Check slug uniqueness
    const existing = await c.env.DB.prepare('SELECT id FROM ai_providers WHERE slug = ?').bind(d.slug).first();
    if (existing) {
      return c.json({ success: false, error: { code: 'DUPLICATE', message: `Slug "${d.slug}" sudah digunakan.` } }, 409);
    }

    // Enforce max 20 providers
    const count: any = await c.env.DB.prepare('SELECT COUNT(*) as cnt FROM ai_providers').first();
    if ((count?.cnt || 0) >= 20) {
      return c.json({ success: false, error: { code: 'LIMIT', message: 'Maksimal 20 provider.' } }, 400);
    }

    // Process & serialize key pool
    let storedKey = d.api_key || '';
    if (storedKey) {
      const keys = parseKeyPool(storedKey);
      if (keys.length > 1) {
        storedKey = JSON.stringify(keys);
      } else if (keys.length === 1) {
        storedKey = keys[0];
      }
      if (storedKey && !isEncrypted(storedKey)) {
        storedKey = await encrypt(storedKey, c.env);
      }
    }

    const mutation = c.env.DB.prepare(`
      INSERT INTO ai_providers (name, slug, api_type, base_url, model, api_key, priority, is_active, max_tokens, temperature, extra_headers, extra_body, capability)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      d.name, d.slug, d.api_type, d.base_url, d.model, storedKey,
      d.priority, d.is_active, d.max_tokens, d.temperature,
      d.extra_headers || '{}', d.extra_body || '{}', d.capability || 'text'
    );

    const currentUser: any = c.get('user');
    const [result] = await c.env.DB.batch([mutation, buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'AI_PROVIDER_CREATE',
      entity_type: 'ai_provider',
      details: `Created AI provider: ${d.name} (${d.slug})`
    }, { kind: 'ai_provider', key: d.slug })]);

    return successResponse(c, { id: result.meta.last_row_id, slug: d.slug }, 'Provider berhasil ditambahkan', 201);
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    console.error('Create AI provider error:', e);
    return Errors.internal(c);
  }
});

// PUT /admin/ai-providers/:id — Update provider (with Multi-Key Pooling & AES-GCM encryption)
admin.put('/ai-providers/:id', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const existing: any = await c.env.DB.prepare('SELECT * FROM ai_providers WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    const body = await c.req.json();
    const validation = validate(updateAiProviderSchema, body);
    if (!validation.success) {
      return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Data tidak valid', details: validation.errors } }, 400);
    }

    const d = validation.data;

    const effectiveType = d.api_type || existing.api_type;
    const effectiveBaseUrl = d.base_url !== undefined ? d.base_url : existing.base_url;
    if ((d.base_url !== undefined || d.api_type !== undefined) && effectiveBaseUrl && effectiveType !== 'gemini_sdk') {
      const urlCheck = validateOutboundAiUrl(effectiveBaseUrl, c.env as any);
      if (!urlCheck.ok) {
        return c.json({ success: false, error: { code: 'INVALID_URL', message: urlCheck.reason } }, 400);
      }
    }

    // Check if api_key was modified or left masked (Smart Mask Reconciliation)
    if (Object.prototype.hasOwnProperty.call(body, 'api_key') && d.api_key !== undefined) {
      const lines = d.api_key.split(/[\r\n]+/).map(s => s.trim()).filter(Boolean);

      // Decrypt existing stored keys to reconcile masked lines
      let existingRawKey = existing.api_key || '';
      if (existingRawKey && isEncrypted(existingRawKey)) {
        existingRawKey = await decrypt(existingRawKey, c.env);
      }
      const existingKeyList = parseKeyPool(existingRawKey);

      if (lines.length === 0) {
        // User explicitly cleared all keys
        d.api_key = '';
      } else {
        // Reconcile each line without collapsing keys that share prefix/suffix or <=8-char '****' masks
        const reconciledKeys: string[] = [];
        const usedExistingIndices = new Set<number>();

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (line.includes('****')) {
            const prefix = line.substring(0, line.indexOf('****'));
            const suffix = line.substring(line.indexOf('****') + 4);
            const matchesMask = (k: string) =>
              (prefix ? k.startsWith(prefix) : true) && (suffix ? k.endsWith(suffix) : true);

            let matchedIdx = -1;
            if (i < existingKeyList.length && !usedExistingIndices.has(i) && matchesMask(existingKeyList[i])) {
              matchedIdx = i;
            } else {
              matchedIdx = existingKeyList.findIndex((k, idx) => !usedExistingIndices.has(idx) && matchesMask(k));
            }
            if (matchedIdx === -1 && i < existingKeyList.length && !usedExistingIndices.has(i)) {
              matchedIdx = i;
            }

            if (matchedIdx !== -1) {
              usedExistingIndices.add(matchedIdx);
              reconciledKeys.push(existingKeyList[matchedIdx]);
            }
          } else {
            // New or modified raw key
            reconciledKeys.push(line);
          }
        }

        // Deduplicate
        const uniqueKeys = Array.from(new Set(reconciledKeys));
        const serialized = uniqueKeys.length > 1 ? JSON.stringify(uniqueKeys) : (uniqueKeys[0] || '');

        if (serialized) {
          d.api_key = await encrypt(serialized, c.env);
        } else {
          d.api_key = '';
        }
      }
    }

    // Check slug uniqueness if changing
    if (d.slug && d.slug !== existing.slug) {
      const slugConflict = await c.env.DB.prepare('SELECT id FROM ai_providers WHERE slug = ? AND id != ?').bind(d.slug, id).first();
      if (slugConflict) {
        return c.json({ success: false, error: { code: 'DUPLICATE', message: `Slug "${d.slug}" sudah digunakan.` } }, 409);
      }
    }

    // Build dynamic update
    const updates: string[] = [];
    const values: any[] = [];
    const fields: Record<string, any> = {
      name: d.name, slug: d.slug, api_type: d.api_type, base_url: d.base_url,
      model: d.model, api_key: d.api_key, priority: d.priority, is_active: d.is_active,
      max_tokens: d.max_tokens, temperature: d.temperature,
      extra_headers: d.extra_headers, extra_body: d.extra_body,
      capability: d.capability,
    };

    for (const [key, val] of Object.entries(fields)) {
      if (Object.prototype.hasOwnProperty.call(body, key) && val !== undefined) {
        updates.push(`${key} = ?`);
        values.push(val);
      }
    }

    if (updates.length === 0) {
      return successResponse(c, null, 'Tidak ada perubahan');
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const currentUser: any = c.get('user');
    await c.env.DB.batch([c.env.DB.prepare(`UPDATE ai_providers SET ${updates.join(', ')} WHERE id = ?`).bind(...values), buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'AI_PROVIDER_UPDATE',
      entity_type: 'ai_provider',
      entity_id: id,
      details: `Updated AI provider: ${d.name || existing.name}`
    })]);

    return successResponse(c, null, 'Provider berhasil diperbarui');
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    console.error('Update AI provider error:', e);
    return Errors.internal(c);
  }
});

// DELETE /admin/ai-providers/:id — Delete provider
admin.delete('/ai-providers/:id', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const existing: any = await c.env.DB.prepare('SELECT name FROM ai_providers WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    const currentUser: any = c.get('user');
    await c.env.DB.batch([c.env.DB.prepare('DELETE FROM ai_providers WHERE id = ?').bind(id), buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'AI_PROVIDER_DELETE',
      entity_type: 'ai_provider',
      entity_id: id,
      details: `Deleted AI provider: ${existing.name}`
    })]);

    return successResponse(c, null, 'Provider berhasil dihapus');
  } catch (e: any) {
    console.error('Delete AI provider error:', e);
    return Errors.internal(c);
  }
});

// POST /admin/ai-providers/:id/check — Check Live
admin.post('/ai-providers/:id/check', requireStrictAdmin, requireAIAdmission, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const ai = new AIService(c.env);
    const result = await ai.checkLive(c.env.DB, id);

    return successResponse(c, result, result.ok ? 'Provider aktif dan responsif' : 'Provider gagal merespons');
  } catch (e: any) {
    console.error('Check AI provider error:', e);
    return c.json({ success: false, error: { code: 'CHECK_FAILED', message: 'Gagal memeriksa koneksi provider AI' } }, 500);
  }
});

// POST /admin/ai-providers/:id/test-image — Live Image Generation Test
admin.post('/ai-providers/:id/test-image', requireStrictAdmin, requireAIAdmission, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const row: any = await c.env.DB.prepare('SELECT * FROM ai_providers WHERE id = ?').bind(id).first();
    if (!row) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    let rawApiKey = row.api_key || '';
    if (isEncrypted(rawApiKey)) {
      try {
        rawApiKey = await decrypt(rawApiKey, c.env);
      } catch (e) {
        return c.json({ success: false, error: { code: 'DECRYPT_FAILED', message: 'Gagal mendekripsi API key' } }, 500);
      }
    }
    const keyList = parseKeyPool(rawApiKey);
    const apiKey = keyList[0] || '';
    if (!apiKey) return c.json({ success: false, error: { code: 'NO_KEY', message: 'API key kosong' } }, 400);

    let body: any = {};
    try { body = await c.req.json(); } catch (_) { }
    const prompt = (body?.prompt || 'clear 2d educational textbook illustration of Indonesian founding father Mohammad Yamin, clean white background, vector art, sharp details').trim();

    const cleanBaseUrl = (row.base_url || 'https://api.vultrinference.com/v1').replace(/\/+$/, '');
    const imgUrlCheck = validateOutboundAiUrl(cleanBaseUrl, c.env as any);
    if (!imgUrlCheck.ok) {
      return c.json({ success: false, error: { code: 'INVALID_URL', message: imgUrlCheck.reason } }, 400);
    }

    const isModelScope = isModelScopeImageProvider(cleanBaseUrl, row.slug, row.name);
    if (isModelScope) {
      try {
        const result = await generateModelScopeImageFromEndpoint({
          apiKey,
          baseUrl: cleanBaseUrl,
          model: row.model || 'Tongyi-MAI/Z-Image-Turbo',
          prompt,
          env: c.env,
          size: '512x512',
          timeoutMs: 32000
        });
        return successResponse(c, {
          url: result.url,
          model: result.model,
          providerTag: 'scope',
          latency_ms: result.latencyMs,
          prompt
        }, `Berhasil generate gambar ModelScope (${result.latencyMs}ms)`);
      } catch (msErr: any) {
        return c.json({ success: false, error: { code: 'MODELSCOPE_API_ERROR', message: String(msErr?.message || 'Gagal menguji ModelScope').substring(0, 300) } }, 400);
      }
    }

    const endpoint = cleanBaseUrl.endsWith('/images/generations') ? cleanBaseUrl : `${cleanBaseUrl}/images/generations`;

    const start = Date.now();
    const res = await fetchNoRedirect(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        prompt: prompt.slice(0, 1500),
        model: row.model || 'z-image-turbo',
        size: '512x512',
        response_format: 'b64_json'
      }),
      signal: AbortSignal.timeout(30000)
    });

    const latency_ms = Date.now() - start;
    if (!res.ok) {
      const errTxt = await res.text();
      return c.json({ success: false, error: { code: 'VULTR_API_ERROR', message: `HTTP ${res.status}: ${errTxt.substring(0, 300)}` } }, 400);
    }

    const data: any = await res.json();
    const item = data?.data?.[0];
    let url = '';
    if (item?.b64_json) {
      url = `data:image/jpeg;base64,${item.b64_json}`;
    } else if (item?.url && typeof item.url === 'string' && /^https:\/\//i.test(item.url.trim())) {
      url = item.url.trim();
    }

    if (!url) {
      return c.json({ success: false, error: { code: 'EMPTY_RESPONSE', message: 'Format respons gambar kosong dari provider' } }, 500);
    }

    return successResponse(c, {
      url,
      model: row.model || 'z-image-turbo',
      providerTag: 'vultr',
      latency_ms,
      prompt
    }, `Berhasil generate stimulus gambar (${latency_ms}ms)`);
  } catch (e: any) {
    console.error('Test image generation error:', e);
    return c.json({ success: false, error: { code: 'GENERATION_FAILED', message: 'Gagal menguji generasi gambar pada provider AI' } }, 500);
  }
});

// POST /admin/ai-providers/fetch-models — Fetch live model list from provider's endpoint
admin.post('/ai-providers/fetch-models', requireStrictAdmin, requireAIAdmission, providerWriteLimit, async (c) => {
  try {
    const body = await c.req.json();
    const { provider_id } = body;
    let effectiveBaseUrl = typeof body.base_url === 'string' ? body.base_url.trim() : '';
    let effectiveApiType = typeof body.api_type === 'string' && body.api_type.trim() ? body.api_type.trim() : 'openai_compat';
    let rawApiKey = typeof body.api_key === 'string' ? body.api_key.trim() : '';

    // Security: when reusing a stored DB key via provider_id, NEVER send it to a different caller-supplied base_url
    let keyCandidates: string[] = [];
    if (provider_id && (!rawApiKey || rawApiKey.includes('****'))) {
      const existing: any = await c.env.DB.prepare('SELECT api_key, base_url, api_type FROM ai_providers WHERE id = ?').bind(provider_id).first();
      if (!existing) {
        return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);
      }
      const storedBase = String(existing.base_url || '').trim().replace(/\/+$/, '');
      const requestedBase = effectiveBaseUrl.replace(/\/+$/, '');
      if (requestedBase && (!storedBase || requestedBase !== storedBase)) {
        return c.json({
          success: false,
          error: {
            code: 'BASE_URL_MISMATCH',
            message: 'Tidak dapat menggunakan API key tersimpan dengan Base URL berbeda. Simpan perubahan Base URL atau masukkan API key secara manual.'
          }
        }, 400);
      }
      effectiveBaseUrl = storedBase || effectiveBaseUrl;
      effectiveApiType = existing.api_type || effectiveApiType;

      if (existing.api_key) {
        let stored = existing.api_key;
        if (isEncrypted(stored)) {
          stored = await decrypt(stored, c.env);
        }
        keyCandidates = parseKeyPool(stored);
      }
    } else if (rawApiKey) {
      keyCandidates = parseKeyPool(rawApiKey);
    }

    if (keyCandidates.length === 0) {
      keyCandidates = [''];
    }

    if (!effectiveBaseUrl && effectiveApiType !== 'gemini_sdk') {
      return c.json({ success: false, error: { code: 'INVALID_URL', message: 'Base URL tidak boleh kosong' } }, 400);
    }

    if (effectiveBaseUrl) {
      const urlCheck = validateOutboundAiUrl(effectiveBaseUrl, c.env as any);
      if (!urlCheck.ok) {
        return c.json({ success: false, error: { code: 'INVALID_URL', message: urlCheck.reason } }, 400);
      }
    }

    let models: string[] = [];
    let lastHttpStatus: number | null = null;

    const fetchWithKey = async (candidateKey: string): Promise<{ ok: true; models: string[] } | { ok: false; status: number }> => {
      if (effectiveApiType === 'gemini_sdk' || (effectiveBaseUrl && effectiveBaseUrl.includes('generativelanguage.googleapis.com'))) {
        const keyParam = candidateKey ? `?key=${encodeURIComponent(candidateKey)}` : '';
        const url = `https://generativelanguage.googleapis.com/v1beta/models${keyParam}`;
        const res = await fetchNoRedirect(url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) return { ok: false, status: res.status };
        const data: any = await res.json();
        return {
          ok: true,
          models: (data.models || [])
            .map((m: any) => (m.name || '').replace(/^models\//, ''))
            .filter((name: string) => name && !name.includes('embedding') && !name.includes('aqa')),
        };
      }

      if (effectiveApiType === 'anthropic' || (effectiveBaseUrl && effectiveBaseUrl.includes('api.anthropic.com'))) {
        const url = 'https://api.anthropic.com/v1/models';
        const res = await fetchNoRedirect(url, {
          headers: {
            'x-api-key': candidateKey,
            'anthropic-version': '2023-06-01',
          },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) return { ok: false, status: res.status };
        const data: any = await res.json();
        return {
          ok: true,
          models: (data.data || []).map((m: any) => m.id || m.name).filter(Boolean),
        };
      }

      // OpenAI Compatible (OpenAI, Mistral, Groq, NVIDIA NIM, OpenRouter, SiliconFlow, Ollama, etc.)
      let cleanUrl = effectiveBaseUrl.replace(/\/+$/, '').replace(/\/chat\/completions\/?$/, '');
      let modelsUrl = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;

      if (!cleanUrl.endsWith('/v1') && !cleanUrl.endsWith('/models') && !cleanUrl.includes('/v1/')) {
        modelsUrl = `${cleanUrl}/v1/models`;
      }

      const headers: Record<string, string> = {
        'Accept': 'application/json',
      };
      if (candidateKey) {
        headers['Authorization'] = `Bearer ${candidateKey}`;
      }
      if (cleanUrl.includes('openrouter.ai') || cleanUrl.includes('xkiro.com')) {
        if (c.env.APP_URL) headers['HTTP-Referer'] = c.env.APP_URL;
        headers['X-Title'] = c.env.APP_NAME || 'RuangKKG';
      }

      let res = await fetchNoRedirect(modelsUrl, { headers, signal: AbortSignal.timeout(15000) });

      // Fallback: If /v1/models returned 404, try /models directly
      if (res.status === 404 && modelsUrl.includes('/v1/models')) {
        const fallbackUrl = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;
        res = await fetchNoRedirect(fallbackUrl, { headers, signal: AbortSignal.timeout(15000) });
      }

      if (!res.ok) return { ok: false, status: res.status };

      const data: any = await res.json();
      let parsedModels: string[] = [];
      if (Array.isArray(data.data)) {
        parsedModels = data.data.map((m: any) => m.id || m.name).filter(Boolean);
      } else if (Array.isArray(data.models)) {
        parsedModels = data.models.map((m: any) => m.name || m.id || m.model).filter(Boolean);
      } else if (Array.isArray(data)) {
        parsedModels = data.map((m: any) => (typeof m === 'string' ? m : m.id || m.name)).filter(Boolean);
      }
      return { ok: true, models: parsedModels };
    };

    for (let i = 0; i < keyCandidates.length; i++) {
      const attempt = await fetchWithKey(keyCandidates[i]);
      if (attempt.ok) {
        models = attempt.models;
        lastHttpStatus = null;
        break;
      }
      lastHttpStatus = attempt.status;
      // Rotate to next key in pool on auth/rate-limit errors; stop immediately on 404/5xx
      if (attempt.status !== 401 && attempt.status !== 403 && attempt.status !== 429) {
        break;
      }
    }

    if (lastHttpStatus !== null) {
      const statusHint =
        lastHttpStatus === 401 ? 'API Key tidak valid atau kedaluwarsa' :
          lastHttpStatus === 403 ? 'Akses ditolak oleh server provider' :
            lastHttpStatus === 404 ? 'Endpoint daftar model (/models) tidak tersedia di server provider' :
              lastHttpStatus === 429 ? 'Rate limit / kuota API key terlampaui' :
                'Server provider mengembalikan error';
      return c.json({
        success: false,
        error: {
          code: 'FETCH_MODELS_FAILED',
          message: `Gagal mengambil daftar model (HTTP ${lastHttpStatus}: ${statusHint})`,
        }
      }, lastHttpStatus >= 400 && lastHttpStatus < 500 ? 400 : 502);
    }

    // Filter out non-generative / embedding / audio / image models
    const nonChatPatterns = /embedding|embed|whisper|tts-|dall-e|moderation|rerank|bge-|flux|stable-diffusion|speech|audio/i;
    const filteredModels = models.filter((m: string) => typeof m === 'string' && m && !nonChatPatterns.test(m));

    // Deduplicate and sort alphabetically (fallback to raw if filter was too aggressive)
    const candidateList = filteredModels.length > 0 ? filteredModels : models;
    const uniqueModels = Array.from(new Set(candidateList)).sort((a, b) => a.localeCompare(b));

    if (uniqueModels.length === 0) {
      return c.json({ success: false, error: { code: 'NO_MODELS', message: 'Tidak ada model yang ditemukan dari server provider.' } }, 404);
    }

    return successResponse(c, {
      count: uniqueModels.length,
      models: uniqueModels,
    }, `Berhasil menemukan ${uniqueModels.length} model`);
  } catch (e: any) {
    if (e instanceof EncryptionError) {
      return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    }
    console.error('Fetch AI provider models error:', e);
    const errName = String(e?.name || '');
    const errText = String(e?.message || '');
    const friendlyMsg =
      errName === 'TimeoutError' || errName === 'AbortError' || /timeout|aborted/i.test(errText)
        ? 'Timeout (15 detik): server provider tidak merespons tepat waktu'
        : /Redirect HTTP \d+/i.test(errText)
          ? errText
          : 'Gagal mengambil daftar model dari server provider';
    return c.json({ success: false, error: { code: 'FETCH_MODELS_FAILED', message: friendlyMsg } }, 502);
  }
});

// PUT /admin/ai-providers/:id/toggle — Toggle active/inactive
admin.put('/ai-providers/:id/toggle', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const existing: any = await c.env.DB.prepare('SELECT name, is_active FROM ai_providers WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    const newState = existing.is_active ? 0 : 1;
    await c.env.DB.batch([c.env.DB.prepare(
      'UPDATE ai_providers SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).bind(newState, id), buildAuditStatement(c.env.DB, {
      user_id: c.get('user').id, action: 'AI_PROVIDER_TOGGLE', entity_type: 'ai_provider', entity_id: id,
      details: { is_active: newState },
    })]);

    return successResponse(c, { is_active: newState }, `Provider ${newState ? 'diaktifkan' : 'dinonaktifkan'}`);
  } catch (e: any) {
    console.error('Toggle AI provider error:', e);
    return Errors.internal(c);
  }
});

// GET /admin/ai-providers/presets — Get preset provider templates (Strict Admin only)
admin.get('/ai-providers/presets', requireStrictAdmin, async (c) => {
  const presets = [
    { name: 'OpenAI GPT-4o', slug: 'openai-gpt4o', api_type: 'openai_compat', base_url: 'https://api.openai.com/v1', model: 'gpt-4o', max_tokens: 8192 },
    { name: 'OpenAI GPT-4o Mini', slug: 'openai-gpt4o-mini', api_type: 'openai_compat', base_url: 'https://api.openai.com/v1', model: 'gpt-4o-mini', max_tokens: 16384 },
    { name: 'Google Gemini 2.0 Flash', slug: 'gemini-flash', api_type: 'openai_compat', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash', max_tokens: 8192 },
    { name: 'Google Gemini 2.5 Flash', slug: 'gemini-25-flash', api_type: 'openai_compat', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash-preview-05-20', max_tokens: 8192 },
    { name: 'Claude Sonnet 4.6 (Direct)', slug: 'claude-anthropic', api_type: 'anthropic', base_url: 'https://api.anthropic.com', model: 'claude-sonnet-4-6-20250514', max_tokens: 8192 },
    { name: 'Mistral Large', slug: 'mistral-large', api_type: 'openai_compat', base_url: 'https://api.mistral.ai/v1', model: 'mistral-large-latest', max_tokens: 16384 },
    { name: 'Groq LLaMA 3.3 70B', slug: 'groq-llama', api_type: 'openai_compat', base_url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', max_tokens: 8192 },
    { name: 'OpenRouter (Auto)', slug: 'openrouter-auto', api_type: 'openai_compat', base_url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o', max_tokens: 8192 },
    { name: 'Together AI', slug: 'together-ai', api_type: 'openai_compat', base_url: 'https://api.together.xyz/v1', model: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', max_tokens: 8192 },
    { name: 'DeepSeek V3', slug: 'deepseek-v3', api_type: 'openai_compat', base_url: 'https://api.deepseek.com/v1', model: 'deepseek-chat', max_tokens: 8192 },
    { name: 'GLM-4 Flash (Zhipu)', slug: 'glm4-flash', api_type: 'openai_compat', base_url: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', max_tokens: 8192 },
    { name: 'ModelScope (Z-Image-Turbo Gratis)', slug: 'modelscope-image', api_type: 'openai_compat', base_url: 'https://api-inference.modelscope.ai/v1', model: 'Tongyi-MAI/Z-Image-Turbo', max_tokens: 4096, capability: 'image' },
    { name: 'Vultr Serverless (Z-Image Turbo)', slug: 'vultr-inference', api_type: 'openai_compat', base_url: 'https://api.vultrinference.com/v1', model: 'z-image-turbo', max_tokens: 4096, capability: 'image' },
    { name: 'Ollama (Local)', slug: 'ollama-local', api_type: 'openai_compat', base_url: 'http://localhost:11434/v1', model: 'llama3', max_tokens: 4096 },
  ];

  return successResponse(c, presets);
});

// ============================================
// Capaian Pembelajaran (CP) Management Routes
// ============================================

// GET /cp — List all CP with optional filters and auto-seeding
admin.get('/cp', async (c) => {
  try {
    const db = c.env.DB;
    // Auto-seed if empty
    await seedDefaultCPToDatabase(db);

    const mapelFilter = c.req.query('mata_pelajaran');
    const faseFilter = c.req.query('fase');
    const searchQuery = c.req.query('search');

    let sql = 'SELECT * FROM capaian_pembelajaran WHERE 1=1';
    const params: any[] = [];

    if (mapelFilter && mapelFilter !== 'all') {
      sql += ' AND mata_pelajaran = ?';
      params.push(mapelFilter);
    }
    if (faseFilter && faseFilter !== 'all') {
      sql += ' AND fase = ?';
      params.push(faseFilter);
    }
    if (searchQuery && searchQuery.trim()) {
      sql += ' AND (mata_pelajaran LIKE ? OR teks_cp LIKE ? OR elemen_json LIKE ?)';
      const term = `%${searchQuery.trim()}%`;
      params.push(term, term, term);
    }

    sql += ' ORDER BY mata_pelajaran ASC, fase ASC';

    const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const result = await stmt.all();

    const items = (result.results || []).map((row: any) => {
      let elements = {};
      try {
        elements = JSON.parse(row.elemen_json || '{}');
      } catch {
        elements = {};
      }
      return {
        ...row,
        elements,
      };
    });

    return successResponse(c, {
      items,
      total: items.length
    });
  } catch (err: any) {
    console.error('Error fetching CP:', err);
    return Errors.internal(c, 'Gagal mengambil data Capaian Pembelajaran');
  }
});

// GET /cp/:id — Get detail of a specific CP
admin.get('/cp/:id', async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id) return Errors.badRequest(c, 'ID tidak valid');

    const row: any = await c.env.DB.prepare('SELECT * FROM capaian_pembelajaran WHERE id = ?').bind(id).first();
    if (!row) return Errors.notFound(c, 'Data CP tidak ditemukan');

    let elements = {};
    try {
      elements = JSON.parse(row.elemen_json || '{}');
    } catch {
      elements = {};
    }

    return successResponse(c, {
      ...row,
      elements
    });
  } catch (err: any) {
    console.error('Error fetching CP detail:', err);
    return Errors.internal(c);
  }
});

// POST /cp — Create new CP (Strict Admin)
admin.post('/cp', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const body = await c.req.json();
    const { mata_pelajaran, fase, teks_cp, elemen_json, regulasi } = body;

    if (typeof mata_pelajaran !== 'string' || typeof fase !== 'string' || typeof teks_cp !== 'string' || !mata_pelajaran.trim() || !fase.trim() || !teks_cp.trim()) {
      return Errors.badRequest(c, 'Mata Pelajaran, Fase, dan Teks CP wajib diisi berupa teks');
    }

    const cleanMapel = mata_pelajaran.trim();
    const cleanFase = fase.trim();
    if (!['Fase A', 'Fase B', 'Fase C'].includes(cleanFase)) {
      return Errors.validation(c, 'Fase harus berupa Fase A, Fase B, atau Fase C');
    }

    let serializedElements = '{}';
    if (elemen_json !== undefined) {
      if (elemen_json && typeof elemen_json === 'object' && !Array.isArray(elemen_json)) {
        serializedElements = JSON.stringify(elemen_json);
      } else if (typeof elemen_json === 'string') {
        try {
          const parsedEl = JSON.parse(elemen_json);
          if (!parsedEl || typeof parsedEl !== 'object' || Array.isArray(parsedEl)) {
            return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
          }
          serializedElements = JSON.stringify(parsedEl);
        } catch {
          return Errors.validation(c, 'Format elemen_json bukan JSON yang valid');
        }
      } else {
        return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
      }
    }

    const reg = (typeof regulasi === 'string' && regulasi.trim() ? regulasi : 'BSKAP No. 046 Tahun 2025').trim();

    const existingCp = await c.env.DB.prepare(
      'SELECT id FROM capaian_pembelajaran WHERE mata_pelajaran = ? AND fase = ?'
    ).bind(cleanMapel, cleanFase).first();
    if (existingCp) {
      return Errors.conflict(c, `CP untuk "${cleanMapel}" (${cleanFase}) sudah ada. Gunakan fitur Edit CP untuk mengubahnya.`);
    }

    await c.env.DB.batch([
      c.env.DB.prepare(`
        INSERT INTO capaian_pembelajaran (mata_pelajaran, fase, teks_cp, elemen_json, regulasi, updated_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(cleanMapel, cleanFase, teks_cp.trim(), serializedElements, reg, currentUser?.id || null),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        details: { action: 'CREATE_CP', mata_pelajaran: cleanMapel, fase: cleanFase },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, null, 'Capaian Pembelajaran berhasil disimpan', 201);
  } catch (err: any) {
    console.error('Error creating CP:', err);
    return Errors.internal(c, 'Gagal menyimpan Capaian Pembelajaran');
  }
});

// PUT /cp/:id — Update existing CP (Strict Admin)
admin.put('/cp/:id', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return Errors.badRequest(c, 'ID tidak valid');

    const existing: any = await c.env.DB.prepare('SELECT * FROM capaian_pembelajaran WHERE id = ?').bind(id).first();
    if (!existing) return Errors.notFound(c, 'Data CP tidak ditemukan');

    const body = await c.req.json();
    const { teks_cp, elemen_json, regulasi, mata_pelajaran, fase } = body;

    let serializedElements = existing.elemen_json;
    if (elemen_json !== undefined) {
      if (elemen_json && typeof elemen_json === 'object' && !Array.isArray(elemen_json)) {
        serializedElements = JSON.stringify(elemen_json);
      } else if (typeof elemen_json === 'string') {
        try {
          const parsedEl = JSON.parse(elemen_json);
          if (!parsedEl || typeof parsedEl !== 'object' || Array.isArray(parsedEl)) {
            return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
          }
          serializedElements = JSON.stringify(parsedEl);
        } catch {
          return Errors.validation(c, 'Format elemen_json bukan JSON yang valid');
        }
      } else {
        return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
      }
    }

    if (mata_pelajaran !== undefined && typeof mata_pelajaran !== 'string') return Errors.validation(c, 'Mata pelajaran tidak valid');
    if (fase !== undefined && typeof fase !== 'string') return Errors.validation(c, 'Fase tidak valid');
    if (teks_cp !== undefined && typeof teks_cp !== 'string') return Errors.validation(c, 'Teks CP tidak valid');
    if (regulasi !== undefined && typeof regulasi !== 'string') return Errors.validation(c, 'Regulasi tidak valid');

    const updatedMapel = mata_pelajaran?.trim() || existing.mata_pelajaran;
    const updatedFase = fase?.trim() || existing.fase;
    if (!['Fase A', 'Fase B', 'Fase C'].includes(updatedFase)) {
      return Errors.validation(c, 'Fase harus berupa Fase A, Fase B, atau Fase C');
    }
    const updatedCp = teks_cp?.trim() || existing.teks_cp;
    const updatedRegulasi = regulasi?.trim() || existing.regulasi;

    if (updatedMapel !== existing.mata_pelajaran || updatedFase !== existing.fase) {
      const conflictCp = await c.env.DB.prepare(
        'SELECT id FROM capaian_pembelajaran WHERE mata_pelajaran = ? AND fase = ? AND id != ?'
      ).bind(updatedMapel, updatedFase, id).first();
      if (conflictCp) {
        return Errors.conflict(c, `CP untuk "${updatedMapel}" (${updatedFase}) sudah ada.`);
      }
    }

    await c.env.DB.batch([
      c.env.DB.prepare(`
        UPDATE capaian_pembelajaran
        SET mata_pelajaran = ?, fase = ?, teks_cp = ?, elemen_json = ?, regulasi = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        updatedMapel,
        updatedFase,
        updatedCp,
        serializedElements,
        updatedRegulasi,
        currentUser?.id || null,
        id
      ),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        entity_id: id,
        details: { action: 'UPDATE_CP', mata_pelajaran: updatedMapel, fase: updatedFase },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, null, 'Capaian Pembelajaran berhasil diperbarui');
  } catch (err: any) {
    console.error('Error updating CP:', err);
    return Errors.internal(c, 'Gagal memperbarui Capaian Pembelajaran');
  }
});

// DELETE /cp/:id — Delete CP (Strict Admin)
admin.delete('/cp/:id', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return Errors.badRequest(c, 'ID tidak valid');

    const existing: any = await c.env.DB.prepare('SELECT mata_pelajaran, fase FROM capaian_pembelajaran WHERE id = ?').bind(id).first();
    if (!existing) return Errors.notFound(c, 'Data CP tidak ditemukan');

    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM capaian_pembelajaran WHERE id = ?').bind(id),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        entity_id: id,
        details: { action: 'DELETE_CP', mata_pelajaran: existing.mata_pelajaran, fase: existing.fase },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      })
    ]);

    return successResponse(c, null, 'Capaian Pembelajaran berhasil dihapus');
  } catch (err: any) {
    console.error('Error deleting CP:', err);
    return Errors.internal(c);
  }
});

// POST /cp/reset — Reset CP to default BSKAP No. 046 Tahun 2025 constants (Strict Admin)
admin.post('/cp/reset', requireStrictAdmin, bulkRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const body = await c.req.json().catch(() => ({}));
    const { mata_pelajaran, fase, reset_all } = body;

    const upsertCpSql = `
      INSERT INTO capaian_pembelajaran (mata_pelajaran, fase, teks_cp, elemen_json, regulasi, updated_by)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(mata_pelajaran, fase) DO UPDATE SET
        teks_cp = excluded.teks_cp,
        elemen_json = excluded.elemen_json,
        regulasi = excluded.regulasi,
        updated_by = excluded.updated_by,
        updated_at = CURRENT_TIMESTAMP
    `;

    if (reset_all) {
      const phases = ['Fase A', 'Fase B', 'Fase C'];
      const subjects = Object.keys(cpData).filter((s) => !CP_DUPLICATE_ALIAS_KEYS.has(s));
      const statements: D1PreparedStatement[] = [];

      for (const subject of subjects) {
        for (const f of phases) {
          const defaultCp = cpData[subject]?.[f];
          if (!defaultCp) continue;
          const defaultElements = cpElementsData[subject]?.[f] || {};
          const reg = (subject === 'B.Sunda' || subject === 'Tatanen di Bale Atikan' || subject === 'AKPK')
            ? 'Muatan Lokal Kurikulum Merdeka'
            : (subject.toLowerCase().includes('agama') || subject.toLowerCase().includes('paibp'))
              ? 'Kepka BKPDM No. 020 Tahun 2026'
              : 'BSKAP No. 046 Tahun 2025';

          statements.push(c.env.DB.prepare(upsertCpSql).bind(
            subject, f, defaultCp, JSON.stringify(defaultElements), reg, currentUser?.id || null
          ));
        }
      }

      const count = statements.length;
      statements.push(buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        details: { action: 'RESET_ALL_CP_TO_BSKAP_DEFAULT', count },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      }));

      await c.env.DB.batch(statements);
      return successResponse(c, { resetCount: count }, 'Semua Capaian Pembelajaran berhasil direset ke standar resmi BSKAP No. 046 Tahun 2025');
    }

    if (mata_pelajaran) {
      const phases = fase ? [fase] : ['Fase A', 'Fase B', 'Fase C'];
      const matchedKey = Object.keys(cpData)
        .filter((k) => !CP_DUPLICATE_ALIAS_KEYS.has(k))
        .find(k => k.toLowerCase() === String(mata_pelajaran).toLowerCase().trim());
      if (!matchedKey) {
        return Errors.notFound(c, `Standar BSKAP untuk mata pelajaran "${mata_pelajaran}"`);
      }

      const statements: D1PreparedStatement[] = [];
      for (const f of phases) {
        const defaultCp = cpData[matchedKey]?.[f];
        if (!defaultCp) continue;
        const defaultElements = cpElementsData[matchedKey]?.[f] || {};
        const reg = (matchedKey === 'B.Sunda' || matchedKey === 'Tatanen di Bale Atikan' || matchedKey === 'AKPK')
          ? 'Muatan Lokal Kurikulum Merdeka'
          : (matchedKey.toLowerCase().includes('agama') || matchedKey.toLowerCase().includes('paibp'))
            ? 'Kepka BKPDM No. 020 Tahun 2026'
            : 'BSKAP No. 046 Tahun 2025';

        statements.push(c.env.DB.prepare(upsertCpSql).bind(
          matchedKey, f, defaultCp, JSON.stringify(defaultElements), reg, currentUser?.id || null
        ));
      }

      const count = statements.length;
      if (count === 0) {
        return Errors.notFound(c, `Standar BSKAP untuk "${matchedKey}" (${fase || 'semua fase'})`);
      }

      statements.push(buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        details: { action: 'RESET_SUBJECT_CP', mata_pelajaran: matchedKey, fase, count },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent')
      }));

      await c.env.DB.batch(statements);
      return successResponse(c, { resetCount: count }, `CP untuk ${matchedKey} berhasil direset ke standar resmi`);
    }

    return Errors.badRequest(c, 'Parameter reset tidak lengkap');
  } catch (err: any) {
    console.error('Error resetting CP:', err);
    return Errors.internal(c, 'Gagal mereset Capaian Pembelajaran');
  }
});

// ============================================
// Enterprise Wave 2: AI FinOps, Quotas, R2 Storage/GC & D1 Backup Snapshots
// ============================================

function isStrictAdminUser(user: any): boolean {
  const role = String(user?.role_extended || user?.role_label || user?.role || '').toLowerCase();
  return role === 'admin' || role === 'super_admin' || user?.role === 'admin';
}

const backupSnapshotRateLimit = rateLimitMiddleware({ maxRequests: 5, windowMs: 5 * 60 * 1000, keyPrefix: 'admin-backup-snapshot' });
const storageOpRateLimit = rateLimitMiddleware({ maxRequests: 15, windowMs: 60 * 1000, keyPrefix: 'admin-storage-op' });

admin.get('/ai/finops', async (c) => {
  try {
    const rawDays = Number(c.req.query('days') || 30);
    const days = Number.isFinite(rawDays) ? rawDays : 30;
    const summary = await getAiFinopsSummary(c.env.DB, days);
    return successResponse(c, summary);
  } catch (err: any) {
    console.error('AI FinOps summary error:', err);
    return Errors.internal(c, 'Gagal memuat ringkasan FinOps AI');
  }
});

admin.get('/ai/quotas', async (c) => {
  try {
    const quotas = await listSchoolAiQuotas(c.env.DB);
    return successResponse(c, quotas);
  } catch (err: any) {
    console.error('List AI quotas error:', err);
    return Errors.internal(c, 'Gagal memuat kebijakan kuota AI');
  }
});

admin.put('/ai/quotas', storageOpRateLimit, async (c) => {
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
    const saved = await upsertSchoolAiQuota(c.env.DB, {
      school_key: schoolKey,
      school_label: schoolLabel,
      daily_request_limit: safeNum(body.daily_request_limit, 150),
      monthly_request_limit: safeNum(body.monthly_request_limit, 3000),
      monthly_token_limit: safeNum(body.monthly_token_limit, 6000000),
      monthly_budget_usd: safeNum(body.monthly_budget_usd, 15),
      is_enabled: Boolean(body.is_enabled),
    }, Number(currentUser.id));

    await createAuditLog(c.env.DB, {
      user_id: Number(currentUser.id),
      action: 'ADMIN_ACTION',
      entity_type: 'ai_school_quotas',
      details: { action: 'UPSERT_AI_QUOTA', ...saved },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent'),
    });

    return successResponse(c, saved, 'Kebijakan kuota AI berhasil disimpan');
  } catch (err: any) {
    console.error('Upsert AI quota error:', err);
    return Errors.internal(c, 'Gagal menyimpan kuota AI');
  }
});

admin.get('/storage/summary', async (c) => {
  try {
    const summary = await getAssessmentStorageSummary(c.env.DB);
    return successResponse(c, {
      ...summary,
      r2_binding_available: Boolean(c.env.STORAGE),
    });
  } catch (err: any) {
    console.error('Storage summary error:', err);
    return Errors.internal(c, 'Gagal memuat ringkasan penyimpanan aset');
  }
});

admin.post('/storage/migrate-r2', storageOpRateLimit, async (c) => {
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

    await createAuditLog(c.env.DB, {
      user_id: Number(currentUser.id),
      action: 'ADMIN_ACTION',
      entity_type: 'assessment_image_assets',
      details: { action: 'MIGRATE_BLOBS_TO_R2', ...result },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent'),
    });

    return successResponse(c, result, `Migrasi selesai: ${result.migrated} aset dipindahkan ke R2`);
  } catch (err: any) {
    console.error('Migrate R2 error:', err);
    return Errors.internal(c, 'Gagal memigrasikan aset gambar ke R2');
  }
});

admin.post('/storage/gc', storageOpRateLimit, async (c) => {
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
    const result = await sweepOrphanAssessmentAssets(c.env.DB, c.env.STORAGE, olderThanHours, limit);

    await createAuditLog(c.env.DB, {
      user_id: Number(currentUser.id),
      action: 'ADMIN_ACTION',
      entity_type: 'assessment_image_assets',
      details: { action: 'GC_ORPHAN_ASSETS', ...result },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent'),
    });

    return successResponse(c, result, `Pembersihan selesai: ${result.deleted_rows} aset yatim dihapus`);
  } catch (err: any) {
    console.error('GC orphan assets error:', err);
    return Errors.internal(c, 'Gagal membersihkan aset gambar yatim');
  }
});

admin.get('/backup/history', async (c) => {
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
    console.error('Backup history error:', err);
    return Errors.internal(c, 'Gagal memuat riwayat backup D1');
  }
});

admin.post('/backup/snapshot', backupSnapshotRateLimit, async (c) => {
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

    await createAuditLog(c.env.DB, {
      user_id: Number(currentUser.id),
      action: 'ADMIN_ACTION',
      entity_type: 'backup_runs',
      details: { action: 'CREATE_R2_BACKUP_SNAPSHOT', r2_key: record.r2_key, size_bytes: record.size_bytes, row_count: record.row_count },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
      user_agent: c.req.header('User-Agent'),
    });

    return successResponse(c, record, 'Snapshot backup D1 berhasil disimpan ke R2 privat');
  } catch (err: any) {
    console.error('Create backup snapshot error:', err);
    return Errors.internal(c, 'Gagal membuat snapshot backup D1 ke R2');
  }
});

export default admin;
