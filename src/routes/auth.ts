import { Hono } from 'hono';
import {
  hashPassword,
  verifyPassword,
  isLegacyPasswordHash,
  generateSessionId,
  getSessionExpiry,
  getCurrentUser,
  getCookie,
  generateCSRFToken,
  invalidateSessionUserCache,
  isAdminRole,
  validatePassword
} from '../lib/auth';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import { successResponse, Errors, ErrorCodes } from '../lib/response';
import {
  validate,
  validateBody,
  loginSchema,
  registerSchema,
  changePasswordSchema
} from '../lib/validation';
import { logger, createRequestContext } from '../lib/logger';
import { createAuditLog } from '../lib/audit';
import { findMatchingSchool, formatStandardSchoolName } from '../lib/school-normalizer';
import { DEFAULT_TENANT_ID } from '../lib/tenant';
import type { User, LoginRequest, RegisterRequest } from '../types';

type Bindings = { DB: D1Database; ENVIRONMENT?: string; APP_URL?: string };

const auth = new Hono<{ Bindings: Bindings }>();

// ============================================
// Get CSRF Token (for SPA to get a fresh token)
// ============================================
auth.get('/csrf-token', (c) => {
  const csrfToken = generateCSRFToken();
  const isProduction = new URL(c.req.url).protocol === 'https:';

  // Set CSRF cookie (c.header with append: mutasi langsung c.res.headers hilang
  // bila tak ada middleware yang memanggil c.header sebelumnya)
  c.header(
    'Set-Cookie',
    `csrf_token=${csrfToken}; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isProduction ? '; Secure' : ''}`,
    { append: true }
  );

  return successResponse(c, { csrf_token: csrfToken });
});

// ============================================
// Login
// ============================================
auth.post('/login', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
  try {
    const body = await c.req.json();

    // Validate input with Zod
    const validation = validate(loginSchema, body);
    if (!validation.success) {
      logger.auth('login_failed', undefined, {
        reason: 'validation_error',
        errors: validation.errors,
        ip: c.req.raw.headers.get('cf-connecting-ip') || 'unknown'
      });
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Data tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { email, password } = validation.data;

    // Find user with school information (support extended roles with pre-0045 fallback)
    let user: any;
    try {
      user = await c.env.DB.prepare(`
        SELECT u.id, u.email, u.password_hash, u.nama,
               COALESCE(u.role_extended, u.role_label, u.role) as role,
               COALESCE(u.role_extended, u.role_label, u.role) as role_label,
               COALESCE(u.role_extended, u.role_label, u.role) as role_extended,
               u.nip, u.sekolah, u.mata_pelajaran, u.no_hp, u.foto_url, u.is_approved, u.is_active, u.sekolah_id, u.tenant_id,
               s.nama as sekolah_nama, s.kepala_sekolah, s.nip_kepala_sekolah, s.kop_surat_url
        FROM users u
        LEFT JOIN sekolah s ON u.sekolah_id = s.id
        WHERE u.email = ?
      `).bind(email.toLowerCase().trim()).first();
    } catch (loginColErr: any) {
      if (!String(loginColErr?.message || loginColErr).includes('role_extended')) throw loginColErr;
      user = await c.env.DB.prepare(`
        SELECT u.id, u.email, u.password_hash, u.nama, COALESCE(u.role_label, u.role) as role, u.role_label,
               u.nip, u.sekolah, u.mata_pelajaran, u.no_hp, u.foto_url, u.is_approved, u.is_active, u.sekolah_id, u.tenant_id,
               s.nama as sekolah_nama, s.kepala_sekolah, s.nip_kepala_sekolah, s.kop_surat_url
        FROM users u
        LEFT JOIN sekolah s ON u.sekolah_id = s.id
        WHERE u.email = ?
      `).bind(email.toLowerCase().trim()).first();
    }

    if (!user) {
      logger.auth('login_failed', undefined, { reason: 'user_not_found', email });
      return Errors.unauthorized(c, 'Email atau password salah');
    }

    // Verify password BEFORE tenant/approval checks to prevent pending-account enumeration
    const isValid = await verifyPassword(password, user.password_hash);
    if (!isValid || user.is_active === 0) {
      logger.auth('login_failed', user.id, { reason: !isValid ? 'invalid_password' : 'inactive_account' });
      return Errors.unauthorized(c, 'Email atau password salah');
    }

    if (user.tenant_id && user.tenant_id !== DEFAULT_TENANT_ID) {
      logger.auth('login_failed', user.id, { reason: 'tenant_not_enabled' });
      return Errors.forbidden(c, 'Akses organisasi ini belum tersedia.');
    }

    // Check if approved (only after credentials are verified)
    if (user.is_approved === 0 || user.is_approved === null) {
      // Allow if role is admin (just in case they were added via SQL and is_approved wasn't set)
      if (!isAdminRole(user) && user.role !== 'operator') {
        logger.auth('login_failed', user.id, { reason: 'not_approved', email });
        return c.json({
          success: false,
          error: {
            code: ErrorCodes.FORBIDDEN,
            message: 'Akun Anda sedang menunggu persetujuan Admin. Silakan hubungi Sekretaris atau Ketua KKG.'
          }
        }, 403);
      }
    }

    let verifiedHash = user.password_hash;
    if (isLegacyPasswordHash(verifiedHash)) {
      const upgradedHash = await hashPassword(password);
      const upgraded = await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?')
        .bind(upgradedHash, user.id, verifiedHash).run();
      if (!upgraded.meta.changes) return Errors.unauthorized(c, 'Data akun berubah. Silakan login kembali.');
      verifiedHash = upgradedHash;
    }

    // Create session
    const sessionId = generateSessionId();
    const expiresAt = getSessionExpiry();

    // The credential fence also covers a reset occurring during hash verification.
    const session = await c.env.DB.prepare(`INSERT INTO sessions (id, user_id, expires_at)
      SELECT ?, id, ? FROM users WHERE id = ? AND password_hash = ? AND (is_active = 1 OR is_active IS NULL)`)
      .bind(sessionId, expiresAt, user.id, verifiedHash).run();
    if (!session.meta.changes) return Errors.unauthorized(c, 'Data akun berubah. Silakan login kembali.');

    // Generate CSRF token
    const csrfToken = generateCSRFToken();

    // Set cookies
    const isProduction = c.req.raw.url.startsWith('https://');
    const cookieOptions = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isProduction ? '; Secure' : ''}`;

    c.header('Set-Cookie', `session=${sessionId}; ${cookieOptions}`, { append: true });
    c.header('Set-Cookie', `csrf_token=${csrfToken}; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isProduction ? '; Secure' : ''}`, { append: true });
    // UI-only login marker (deliberately NOT HttpOnly): lets the boot shell hide the
    // pre-rendered public landing page before /auth/me resolves, avoiding a landing
    // flash on hard reload for logged-in users. Never used for auth decisions.
    c.header('Set-Cookie', `kkg_logged_in=1; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${isProduction ? '; Secure' : ''}`, { append: true });

    // Update last_login_at timestamp (ISO-8601 UTC format with explicit 'Z')
    const loginTimestamp = new Date().toISOString();
    try {
      await c.env.DB.prepare(
        'UPDATE users SET last_login_at = ? WHERE id = ?'
      ).bind(loginTimestamp, user.id).run();
    } catch (err) {
      try {
        await c.env.DB.prepare(
          "UPDATE users SET last_login_at = datetime('now') WHERE id = ?"
        ).bind(user.id).run();
      } catch (_) {}
      console.warn('Failed to update last_login_at:', err);
    }

    logger.auth('login', user.id, { email: user.email });

    // Audit Log
    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'USER_LOGIN',
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown',
      user_agent: c.req.header('User-Agent') || 'unknown'
    });

    // Auto-repair missing sekolah_id
    let resolvedSekolahId = user.sekolah_id;
    let kepalaSekolah = user.kepala_sekolah;
    let nipKepalaSekolah = user.nip_kepala_sekolah;
    let kopSuratUrl = user.kop_surat_url;

    if (!resolvedSekolahId && user.sekolah) {
      const matched: any = await c.env.DB.prepare('SELECT id, kepala_sekolah, nip_kepala_sekolah, kop_surat_url FROM sekolah WHERE nama = ? LIMIT 1').bind(user.sekolah).first();
      if (matched) {
        resolvedSekolahId = matched.id;
        kepalaSekolah = matched.kepala_sekolah;
        nipKepalaSekolah = matched.nip_kepala_sekolah;
        kopSuratUrl = matched.kop_surat_url;
        await c.env.DB.prepare('UPDATE users SET sekolah_id = ? WHERE id = ?').bind(resolvedSekolahId, user.id).run();
        console.log(`[AUTH] Auto-repaired sekolah_id for user ${user.id} (${user.sekolah})`);
      }
    }

    return successResponse(c, {
      user: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        role_label: user.role_label || user.role,
        nip: user.nip,
        sekolah: user.sekolah,
        sekolah_id: resolvedSekolahId,
        sekolah_nama: user.sekolah_nama || user.sekolah,
        kepala_sekolah: kepalaSekolah,
        nip_kepala_sekolah: nipKepalaSekolah,
        kop_surat_url: kopSuratUrl,
        mata_pelajaran: user.mata_pelajaran,
        no_hp: user.no_hp,
        foto_url: user.foto_url,
      }
    }, 'Login berhasil');
  } catch (e: any) {
    logger.error('Login error', e instanceof Error ? e : new Error('Unknown login error'), createRequestContext(c));
    return Errors.internal(c);
  }
});

// ============================================
// Register
// ============================================
auth.post('/register', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
  try {
    const body = await c.req.json();

    // Validate input with Zod
    const validation = validate(registerSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Data tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { nama, email, password, nip, no_hp, sekolah } = validation.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Check if email exists
    const existingUser: any = await c.env.DB.prepare(
      'SELECT id FROM users WHERE email = ?'
    ).bind(normalizedEmail).first();

    if (existingUser) {
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.DUPLICATE,
          message: 'Email sudah terdaftar'
        }
      }, 409);
    }

    // Hash password with PBKDF2
    const passwordHash = await hashPassword(password);

    // Resolve sekolah_id and canonical name to prevent duplicates (e.g. "SD Negeri 2 Nangerang" vs "SDN 2 Nangerang")
    let sekolahId: number | null = null;
    let resolvedSekolahName: string | null = sekolah?.trim() || null;

    if (resolvedSekolahName) {
      try {
        const schoolsResult = await c.env.DB.prepare('SELECT id, nama FROM sekolah').all();
        const existingSchools = (schoolsResult?.results || []) as { id: number; nama: string }[];
        const matched = findMatchingSchool(resolvedSekolahName, existingSchools);

        if (matched) {
          sekolahId = matched.id;
          resolvedSekolahName = matched.nama; // Use canonical registered name
        } else {
          // Standardize school format on user row; defer master sekolah creation until admin approval
          resolvedSekolahName = formatStandardSchoolName(resolvedSekolahName);
        }
      } catch (err) {
        console.error('Error resolving canonical sekolah:', err);
      }
    }

    // Insert user
    const result = await c.env.DB.prepare(`
      INSERT INTO users (nama, email, password_hash, role, nip, no_hp, sekolah, sekolah_id, is_approved)
      VALUES (?, ?, ?, 'user', ?, ?, ?, ?, 0)
    `).bind(
      nama.trim(),
      normalizedEmail,
      passwordHash,
      nip?.trim() || null,
      no_hp?.trim() || null,
      resolvedSekolahName,
      sekolahId
    ).run();

    const userId = result.meta.last_row_id as number;

    logger.auth('register', userId, { email: normalizedEmail });

    return successResponse(c, {
      user: {
        id: userId,
        nama: nama.trim(),
        email: normalizedEmail,
        role: 'user',
      },
      requireApproval: true
    }, 'Registrasi berhasil. Akun Anda sedang menunggu persetujuan Admin. Silakan hubungi Sekretaris atau Ketua KKG.', 201);
  } catch (e: any) {
    logger.error('Register error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Logout
// ============================================
auth.post('/logout', async (c) => {
  try {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');

    if (sessionId) {
      // Get user before deleting session
      const session: any = await c.env.DB.prepare(
        'SELECT user_id FROM sessions WHERE id = ?'
      ).bind(sessionId).first();

      await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
      invalidateSessionUserCache(sessionId);

      if (session) {
        logger.auth('logout', session.user_id);

        await createAuditLog(c.env.DB, {
          user_id: session.user_id,
          action: 'USER_LOGOUT',
          ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown',
          user_agent: c.req.header('User-Agent') || 'unknown'
        });
      }
    }

    // Clear cookies (including the UI-only login marker)
    c.header('Set-Cookie', 'session=; Path=/; Max-Age=0', { append: true });
    c.header('Set-Cookie', 'csrf_token=; Path=/; Max-Age=0', { append: true });
    c.header('Set-Cookie', 'kkg_logged_in=; Path=/; Max-Age=0', { append: true });

    return successResponse(c, null, 'Logout berhasil');
  } catch (e: any) {
    logger.error('Logout error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Get Current User
// ============================================
auth.get('/me', async (c) => {
  try {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    if (!sessionId) {
      return Errors.unauthorized(c);
    }

    let user: any = await getCurrentUser(c.env.DB, sessionId);
    if (!user) {
      // Clear invalid session cookie (and the UI-only login marker so the boot
      // shell no longer hides the landing page for this browser)
      c.header('Set-Cookie', 'session=; Path=/; Max-Age=0', { append: true });
      c.header('Set-Cookie', 'kkg_logged_in=; Path=/; Max-Age=0', { append: true });
      return Errors.unauthorized(c);
    }

    // Auto-repair missing sekolah_id context for reloads
    let kepalaSekolah = user.kepala_sekolah;
    let nipKepalaSekolah = user.nip_kepala_sekolah;
    let kopSuratUrl = user.kop_surat_url;
    let resolvedSekolahId = user.sekolah_id;

    if (!resolvedSekolahId && user.sekolah) {
      const matched: any = await c.env.DB.prepare('SELECT id, kepala_sekolah, nip_kepala_sekolah, kop_surat_url FROM sekolah WHERE nama = ? LIMIT 1').bind(user.sekolah).first();
      if (matched) {
        resolvedSekolahId = matched.id;
        kepalaSekolah = matched.kepala_sekolah;
        nipKepalaSekolah = matched.nip_kepala_sekolah;
        kopSuratUrl = matched.kop_surat_url;
        await c.env.DB.prepare('UPDATE users SET sekolah_id = ? WHERE id = ?').bind(resolvedSekolahId, user.id).run();
      }
    }

    // Refresh the UI-only login marker so browsers whose session predates the
    // marker (logged in before this shipped) self-heal: the next hard reload
    // will hide the pre-rendered landing shell before first paint. Never used
    // for auth decisions.
    const meIsProduction = c.req.raw.url.startsWith('https://');
    c.header('Set-Cookie', `kkg_logged_in=1; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}${meIsProduction ? '; Secure' : ''}`, { append: true });

    return successResponse(c, {
      user: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        role_label: user.role_label || user.role,
        nip: user.nip,
        sekolah: user.sekolah,
        sekolah_id: resolvedSekolahId,
        sekolah_nama: user.sekolah_nama || user.sekolah,
        kepala_sekolah: kepalaSekolah,
        nip_kepala_sekolah: nipKepalaSekolah,
        kop_surat_url: kopSuratUrl,
        mata_pelajaran: user.mata_pelajaran,
        no_hp: user.no_hp,
        foto_url: user.foto_url,
      }
    });
  } catch (e: any) {
    logger.error('Get current user error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Change Password
// ============================================
auth.post('/change-password', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
  try {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
      return Errors.unauthorized(c);
    }

    const body = await c.req.json();

    // Validate input with Zod
    const validation = validate(changePasswordSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Data tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const { current_password, new_password } = validation.data;

    // Get current password hash
    const userData: any = await c.env.DB.prepare(
      'SELECT password_hash FROM users WHERE id = ?'
    ).bind(user.id).first();

    // Verify current password
    const isValid = await verifyPassword(current_password, userData.password_hash);
    if (!isValid) {
      logger.auth('password_change', user.id, { success: false, reason: 'invalid_current_password' });
      return Errors.unauthorized(c, 'Password saat ini tidak benar');
    }

    // Hash new password
    const newHash = await hashPassword(new_password);

    // Update password
    await c.env.DB.prepare(
      'UPDATE users SET password_hash = ?, updated_at = datetime("now") WHERE id = ?'
    ).bind(newHash, user.id).run();

    // Invalidate other sessions
    await c.env.DB.prepare(
      'DELETE FROM sessions WHERE user_id = ? AND id != ?'
    ).bind(user.id, sessionId).run();

    logger.auth('password_change', user.id, { success: true });

    return successResponse(c, null, 'Password berhasil diubah');
  } catch (e: any) {
    logger.error('Change password error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Forgot Password - Request Reset
// ============================================
auth.post('/forgot-password', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
  try {
    const body = await c.req.json();
    const email = body.email?.toLowerCase().trim();

    if (!email) {
      return Errors.validation(c, 'Email harus diisi');
    }

    // Find user
    const user: any = await c.env.DB.prepare(
      'SELECT id, nama, email FROM users WHERE email = ?'
    ).bind(email).first();

    // Always return success to prevent email enumeration
    if (!user) {
      logger.auth('forgot_password', undefined, { email, found: false });
      return successResponse(c, null, 'Jika email terdaftar, Anda akan menerima link reset password.');
    }

    // Import email functions
    const { generateResetToken, getResetTokenExpiry, sendEmail, getPasswordResetEmailTemplate } = await import('../lib/email');

    // Generate reset token
    const token = generateResetToken();
    const expiresAt = getResetTokenExpiry();

    // Invalidate existing tokens for this user
    await c.env.DB.prepare(
      'UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0'
    ).bind(user.id).run();

    // Save token to database
    await c.env.DB.prepare(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)'
    ).bind(user.id, token, expiresAt).run();

    // Get email & canonical origin settings
    const emailSettings = await c.env.DB.prepare(
      "SELECT key, value FROM settings WHERE key IN ('email_provider', 'email_api_key', 'email_from', 'app_url', 'nama_kkg')"
    ).all();

    const settings: any = {};
    emailSettings.results?.forEach((row: any) => {
      settings[row.key] = row.value;
    });

    // Build reset URL from trusted APP_URL / settings.app_url (prevents Host header poisoning)
    const configuredBase = String(settings.app_url || c.env?.APP_URL || '').trim().replace(/\/+$/, '');
    const fallbackOrigin = new URL(c.req.url).origin;
    const baseUrl = /^https?:\/\//i.test(configuredBase) ? configuredBase : fallbackOrigin;
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

    // Send email if configured
    if (settings.email_api_key && settings.email_from) {
      const emailTemplate = getPasswordResetEmailTemplate(resetUrl, user.nama);

      await sendEmail(
        {
          provider: settings.email_provider || 'resend',
          apiKey: settings.email_api_key,
          from: settings.email_from
        },
        {
          to: user.email,
          subject: `Reset Password - Portal Digital ${settings.nama_kkg || 'KKG'}`,
          html: emailTemplate.html,
          text: emailTemplate.text
        }
      );

      logger.auth('forgot_password', user.id, { email: user.email, email_sent: true });
    } else {
      const isDev = c.env?.ENVIRONMENT === 'development';
      logger.auth('forgot_password', user.id, {
        email: user.email,
        email_sent: false,
        ...(isDev ? { dev_reset_url: resetUrl } : {})
      });
      if (isDev) {
        console.log(`[DEV] Password reset link for ${email}: ${resetUrl}`);
      }
    }

    return successResponse(c, null, 'Jika email terdaftar, Anda akan menerima link reset password.');
  } catch (e: any) {
    logger.error('Forgot password error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Reset Password - Use Token
// ============================================
auth.post('/reset-password', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
  try {
    const body = await c.req.json();
    const { token, new_password } = body;

    if (!token || !new_password) {
      return Errors.validation(c, 'Token dan password baru harus diisi');
    }

    // Validate password strength consistently with registration/change-password
    const pwCheck = validatePassword(new_password);
    if (!pwCheck.valid) {
      return Errors.validation(c, pwCheck.message);
    }

    // Atomically consume valid non-expired token (normalizing ISO-8601 expires_at via datetime())
    const resetToken: any = await c.env.DB.prepare(`
      UPDATE password_reset_tokens
      SET used = 1
      WHERE token = ? AND used = 0 AND datetime(expires_at) > datetime('now')
      RETURNING user_id
    `).bind(token).first();

    if (!resetToken) {
      logger.auth('reset_password', undefined, { token: String(token).substring(0, 8) + '...', valid: false });
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.INVALID_TOKEN,
          message: 'Token tidak valid atau sudah kadaluarsa. Silakan minta link reset password baru.'
        }
      }, 400);
    }

    // Hash new password
    const newHash = await hashPassword(new_password);

    // Update password
    await c.env.DB.prepare(
      'UPDATE users SET password_hash = ?, updated_at = datetime("now") WHERE id = ?'
    ).bind(newHash, resetToken.user_id).run();

    // Invalidate all sessions for this user
    await c.env.DB.prepare(
      'DELETE FROM sessions WHERE user_id = ?'
    ).bind(resetToken.user_id).run();

    logger.auth('reset_password', resetToken.user_id, { success: true });

    return successResponse(c, null, 'Password berhasil direset. Silakan login dengan password baru.');
  } catch (e: any) {
    logger.error('Reset password error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Verify Reset Token
// ============================================
auth.get('/verify-reset-token/:token', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
  try {
    const token = c.req.param('token');

    const resetToken: any = await c.env.DB.prepare(`
      SELECT id FROM password_reset_tokens 
      WHERE token = ? AND used = 0 AND datetime(expires_at) > datetime('now')
    `).bind(token).first();

    return successResponse(c, { valid: !!resetToken });
  } catch (e: any) {
    logger.error('Verify reset token error', e);
    return Errors.internal(c);
  }
});

export default auth;
