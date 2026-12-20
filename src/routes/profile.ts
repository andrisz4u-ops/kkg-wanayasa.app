import { Hono } from 'hono';
import { getCurrentUser, getCookie, hashPassword, verifyPassword, validatePassword, invalidateSessionUserCache } from '../lib/auth';
import { successResponse, Errors, validateRequired } from '../lib/response';
import { logger } from '../lib/logger';
import { createAuditLog } from '../lib/audit';
import { resolveProfileSchool } from '../lib/profile-school-resolver';
import { isSafeLogoOrKopUrl } from '../lib/url-safety';
import { validateUpload } from '../lib/file-ownership';
import { uploadFile, deleteFile, StorageBindings } from '../lib/storage';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';

type Bindings = { DB: D1Database } & StorageBindings;

const profile = new Hono<{ Bindings: Bindings }>();

function extractInternalProfilePhotoKey(url: string | null | undefined): string | null {
    if (!url || typeof url !== 'string') return null;
    const match = url.match(/(?:^|\/)(profiles\/[a-zA-Z0-9._-]+)$/);
    return match ? match[1] : null;
}

// Get current user profile
profile.get('/', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    // Get full user profile including fields not in session
    try {
        let fullProfile: any;
        try {
            fullProfile = await c.env.DB.prepare(`
      SELECT id, nama, email, COALESCE(role_extended, role_label, role) as role, role_extended, role_label, nip, nik, mata_pelajaran, sekolah, no_hp, alamat, foto_url, created_at
      FROM users WHERE id = ?
    `).bind(user.id).first();
        } catch {
            fullProfile = await c.env.DB.prepare(`
      SELECT id, nama, email, COALESCE(role_label, role) as role, nip, nik, mata_pelajaran, sekolah, no_hp, alamat, foto_url, created_at
      FROM users WHERE id = ?
    `).bind(user.id).first();
        }

        return successResponse(c, fullProfile);
    } catch (e: any) {
        logger.error('Get profile error', e, { userId: user.id });
        return Errors.internal(c);
    }
});

// Update user profile (supports both JSON and multipart/form-data with optional photo upload)
profile.put('/', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const contentType = (c.req.header('Content-Type') || '').toLowerCase();
        const isMultipart = contentType.includes('multipart/form-data');
        const body: any = isMultipart ? await c.req.parseBody() : await c.req.json();
        const nama = typeof body.nama === 'string' ? body.nama : '';
        const nip = typeof body.nip === 'string' ? body.nip : undefined;
        const hasNikField = Object.prototype.hasOwnProperty.call(body, 'nik') && body.nik !== undefined;
        const nik = typeof body.nik === 'string' ? body.nik : undefined;
        const mata_pelajaran = typeof body.mata_pelajaran === 'string' ? body.mata_pelajaran : undefined;
        const sekolah = typeof body.sekolah === 'string' ? body.sekolah : undefined;
        const no_hp = typeof body.no_hp === 'string' ? body.no_hp : undefined;
        const alamat = typeof body.alamat === 'string' ? body.alamat : undefined;
        const foto = isMultipart ? (body.foto as File | undefined) : undefined;

        if (!nama || nama.trim().length < 2) {
            return Errors.validation(c, 'Nama tidak boleh kosong (minimal 2 karakter)');
        }

        const resolvedSchool = await resolveProfileSchool(c.env.DB, sekolah);
        const existingRow: any = await c.env.DB.prepare('SELECT foto_url, nik FROM users WHERE id = ?').bind(user.id).first();
        const nextNik: string | null = hasNikField ? (nik?.trim() || null) : (existingRow?.nik ?? null);
        const previousFotoUrl: string | null = existingRow?.foto_url ?? user.foto_url ?? null;
        let fotoUrl: string | null = previousFotoUrl;
        let uploadedNewPhoto = false;

        if (foto && typeof foto === 'object' && foto.name) {
            if (!foto.type || !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(foto.type.toLowerCase())) {
                return Errors.validation(c, 'File foto harus berupa gambar JPG, PNG, GIF, atau WebP yang valid');
            }
            if (foto.size > 5 * 1024 * 1024) {
                return Errors.validation(c, 'Ukuran foto maksimal 5MB');
            }
            const fotoBytes = new Uint8Array(await foto.arrayBuffer());
            const validationErr = validateUpload(foto, fotoBytes);
            if (validationErr) {
                return Errors.validation(c, validationErr);
            }

            const uploadResult = await uploadFile(c.env, foto, 'profiles');
            if (uploadResult.error) {
                return Errors.internal(c, `Upload foto gagal: ${uploadResult.error}`);
            }
            fotoUrl = uploadResult.url;
            uploadedNewPhoto = true;
        }

        await c.env.DB.prepare(`
      UPDATE users 
      SET nama = ?, nip = ?, nik = ?, mata_pelajaran = ?, sekolah = ?, sekolah_id = ?, no_hp = ?, alamat = ?, foto_url = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(
            nama.trim(),
            nip?.trim() || null,
            nextNik,
            mata_pelajaran?.trim() || null,
            resolvedSchool.sekolah,
            resolvedSchool.sekolah_id,
            no_hp?.trim() || null,
            alamat?.trim() || null,
            fotoUrl,
            user.id
        ).run();

        // Clean up old internal R2 profile photo after successful DB update
        if (uploadedNewPhoto && previousFotoUrl && previousFotoUrl !== fotoUrl) {
            const oldKey = extractInternalProfilePhotoKey(previousFotoUrl);
            if (oldKey) {
                await deleteFile(c.env, oldKey).catch(() => {});
            }
        }

        invalidateSessionUserCache(sessionId);
        logger.info('Profile updated', { userId: user.id });

        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'USER_PROFILE_UPDATE',
            entity_type: 'users',
            entity_id: user.id,
            details: { nama: nama.trim(), nip: nip?.trim() || null, sekolah: resolvedSchool.sekolah, photo_updated: uploadedNewPhoto },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown',
            user_agent: c.req.header('User-Agent') || 'unknown'
        });

        return successResponse(c, {
            id: user.id,
            nama: nama.trim(),
            nip: nip?.trim() || null,
            nik: nextNik,
            mata_pelajaran: mata_pelajaran?.trim() || null,
            sekolah: resolvedSchool.sekolah,
            no_hp: no_hp?.trim() || null,
            alamat: alamat?.trim() || null,
            foto_url: fotoUrl,
        }, 'Profil berhasil diperbarui');
    } catch (e: any) {
        logger.error('Update profile error', e, { userId: user.id });
        return Errors.internal(c);
    }
});

// Change password
profile.put('/password', rateLimitMiddleware(RATE_LIMITS.auth), async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const body = await c.req.json();
        const { current_password, new_password, confirm_password } = body;

        const validation = validateRequired(body, ['current_password', 'new_password', 'confirm_password']);
        if (!validation.valid) {
            return Errors.validation(c, `Field berikut harus diisi: ${validation.missing.join(', ')}`);
        }

        if (new_password !== confirm_password) {
            return Errors.validation(c, 'Konfirmasi password tidak cocok');
        }

        const passValidation = validatePassword(new_password);
        if (!passValidation.valid) {
            return Errors.validation(c, passValidation.message);
        }

        // Verify current password
        // Need to get password hash from DB first as it's not in session
        const userCreds: any = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
        const isValid = await verifyPassword(current_password, userCreds.password_hash);

        if (!isValid) {
            return Errors.validation(c, 'Password saat ini salah');
        }

        // Hash new password
        const newHash = await hashPassword(new_password);

        await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = datetime("now") WHERE id = ?')
            .bind(newHash, user.id).run();

        // Revoke all other active sessions for this user upon password change
        if (sessionId) {
            await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
                .bind(user.id, sessionId).run().catch(() => {});
        } else {
            await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?')
                .bind(user.id).run().catch(() => {});
        }

        invalidateSessionUserCache(sessionId);
        logger.info('Password changed', { userId: user.id });

        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'USER_PASSWORD_RESET',
            entity_type: 'users',
            entity_id: user.id,
            details: 'Perubahan kata sandi mandiri pengguna',
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown',
            user_agent: c.req.header('User-Agent') || 'unknown'
        });

        return successResponse(c, null, 'Password berhasil diubah');
    } catch (e: any) {
        logger.error('Change password error', e, { userId: user.id });
        return Errors.internal(c);
    }
});

// Update profile photo
profile.post('/photo', async (c) => {
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);

    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const body = await c.req.json();
        const { photo_url } = body;

        if (!photo_url || typeof photo_url !== 'string' || !photo_url.trim()) {
            return Errors.validation(c, 'URL foto tidak boleh kosong');
        }
        const safePhotoUrl = photo_url.trim();
        if (!isSafeLogoOrKopUrl(safePhotoUrl)) {
            return Errors.validation(c, 'URL foto profil tidak valid atau tidak diizinkan');
        }

        await c.env.DB.prepare('UPDATE users SET foto_url = ?, updated_at = datetime("now") WHERE id = ?')
            .bind(safePhotoUrl, user.id).run();

        invalidateSessionUserCache(sessionId);
        logger.info('Profile photo updated', { userId: user.id, photo_url: safePhotoUrl });

        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'USER_PROFILE_UPDATE',
            entity_type: 'users',
            entity_id: user.id,
            details: 'Pembaruan foto profil pengguna',
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown',
            user_agent: c.req.header('User-Agent') || 'unknown'
        });

        return successResponse(c, { photo_url }, 'Foto profil berhasil diperbarui');
    } catch (e: any) {
        logger.error('Update profile photo error', e, { userId: user.id });
        return Errors.internal(c);
    }
});

export default profile;
