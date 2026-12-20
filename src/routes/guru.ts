import { Hono } from 'hono';
import { getCurrentUser, getCookie, isAdminRole, invalidateSessionUserCache } from '../lib/auth';
import { getEffectiveRole } from '../lib/permissions';
import { createAuditLog } from '../lib/audit';
import { successResponse, Errors } from '../lib/response';

import { validateUpload } from '../lib/file-ownership';
import { uploadFile, deleteFile, StorageBindings } from '../lib/storage';
import { resolveProfileSchool } from '../lib/profile-school-resolver';

type Bindings = {
  DB: D1Database;
} & StorageBindings;

const guru = new Hono<{ Bindings: Bindings }>();
// Strict member directory projection: excludes no_hp (PII) and masks NIP for non-privileged viewers
const directoryColumns = 'id, nama, email, COALESCE(role_extended, role_label, role) AS role, nip, sekolah, mata_pelajaran, foto_url';

function isPrivilegedDirectoryViewer(user: any): boolean {
  if (!user) return false;
  if (isAdminRole(user)) return true;
  const eff = getEffectiveRole(user);
  return eff === 'pengawas' || eff === 'ketua_kkg';
}

function maskNipForDirectory(nip: string | null | undefined, showFull: boolean): string | null {
  if (!nip) return null;
  const clean = String(nip).trim();
  if (!clean) return null;
  if (showFull || clean.length <= 8) return clean;
  return `${clean.slice(0, 8)}${'•'.repeat(Math.min(10, clean.length - 8))}`;
}

function extractInternalProfilePhotoKey(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/(?:^|\/)(profiles\/[a-zA-Z0-9._-]+)$/);
  return match ? match[1] : null;
}

// Get all active & approved guru (authenticated members only)
guru.get('/', async (c) => {
  try {
    const search = c.req.query('search') || '';
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);
    if (!user) {
      return Errors.unauthorized(c, 'Silakan login untuk mengakses Direktori Guru');
    }

    const canSeeFullPii = isPrivilegedDirectoryViewer(user);

    let query = `SELECT ${directoryColumns} FROM users WHERE (is_active = 1 OR is_active IS NULL) AND is_approved = 1`;
    const params: any[] = [];

    if (search) {
      const searchTerm = `%${search}%`;
      let searchConditions = `(nama LIKE ? OR sekolah LIKE ? OR mata_pelajaran LIKE ?`;
      params.push(searchTerm, searchTerm, searchTerm);

      // Only privileged viewers can search by NIP; no_hp is never searchable in directory
      if (canSeeFullPii) {
        searchConditions += ` OR nip LIKE ?`;
        params.push(searchTerm);
      }

      searchConditions += `)`;
      query += ` AND ${searchConditions}`;
    }

    query += ` ORDER BY nama ASC LIMIT 100`;

    const stmt = c.env.DB.prepare(query);
    const results = params.length > 0
      ? await stmt.bind(...params).all()
      : await stmt.all();

    const rows = (results.results || []).map((row: any) => ({
      ...row,
      nip: maskNipForDirectory(row.nip, canSeeFullPii || Number(row.id) === Number(user.id)),
    }));

    return successResponse(c, rows);
  } catch (e: any) {
    console.error('Get guru error:', e);
    return Errors.internal(c);
  }
});

// Get summary stats & sample avatars for public landing page (non-blocking, fast, approved active only)
guru.get('/public-summary', async (c) => {
  try {
    const totalCount: any = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM users WHERE (is_active = 1 OR is_active IS NULL) AND is_approved = 1'
    ).first();

    const sampleMembers = await c.env.DB.prepare(
      'SELECT id, nama, foto_url FROM users WHERE (is_active = 1 OR is_active IS NULL) AND is_approved = 1 ORDER BY id ASC LIMIT 4'
    ).all();

    return successResponse(c, {
      total: totalCount?.count || 0,
      samples: sampleMembers.results || []
    });
  } catch (e: any) {
    console.error('Get guru public-summary error:', e);
    return successResponse(c, { total: 0, samples: [] });
  }
});

// Get guru by ID (authenticated members only, active & approved only)
guru.get('/:id', async (c) => {
  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID guru tidak valid');
    }

    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user: any = await getCurrentUser(c.env.DB, sessionId);
    if (!user) {
      return Errors.unauthorized(c, 'Silakan login untuk melihat detail pendidik');
    }

    const canSeeFullPii = isPrivilegedDirectoryViewer(user) || Number(user.id) === Number(id);
    const result: any = await c.env.DB.prepare(`
      SELECT ${directoryColumns}, created_at
      FROM users
      WHERE id = ? AND (is_active = 1 OR is_active IS NULL) AND is_approved = 1
    `).bind(id).first();

    if (!result) {
      return Errors.notFound(c, 'Guru');
    }

    return successResponse(c, {
      ...result,
      nip: maskNipForDirectory(result.nip, canSeeFullPii),
    });
  } catch (e: any) {
    console.error('Get guru detail error:', e);
    return Errors.internal(c);
  }
});

// Update profile (self only — kept synchronized with PUT /api/profile including nik, photo cleanup & audit)
guru.put('/profile', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const contentType = (c.req.header('Content-Type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');
    const body: any = isJson ? await c.req.json() : await c.req.parseBody();
    const nama = typeof body.nama === 'string' ? body.nama : '';
    const nip = typeof body.nip === 'string' ? body.nip : undefined;
    const hasNikField = Object.prototype.hasOwnProperty.call(body, 'nik') && body.nik !== undefined;
    const nik = typeof body.nik === 'string' ? body.nik : undefined;
    const sekolah = typeof body.sekolah === 'string' ? body.sekolah : undefined;
    const mata_pelajaran = typeof body.mata_pelajaran === 'string' ? body.mata_pelajaran : undefined;
    const no_hp = typeof body.no_hp === 'string' ? body.no_hp : undefined;
    const alamat = typeof body.alamat === 'string' ? body.alamat : undefined;
    const foto = isJson ? undefined : (body.foto as File | undefined);

    if (!nama || nama.trim().length < 2) {
      return Errors.validation(c, 'Nama minimal 2 karakter');
    }

    const existingRow: any = await c.env.DB.prepare('SELECT foto_url, nik FROM users WHERE id = ?').bind(user.id).first();
    const nextNik: string | null = hasNikField ? (nik?.trim() || null) : (existingRow?.nik ?? null);
    const previousFotoUrl: string | null = existingRow?.foto_url ?? user.foto_url ?? null;
    let fotoUrl: string | null = previousFotoUrl;
    let uploadedNewPhoto = false;
    const resolvedSchool = await resolveProfileSchool(c.env.DB, sekolah);

    // Handle photo upload (validated with magic-byte raster signature check)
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
      SET nama = ?, nip = ?, nik = ?, sekolah = ?, sekolah_id = ?, mata_pelajaran = ?, no_hp = ?, alamat = ?, foto_url = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(
      nama.trim(),
      nip?.trim() || null,
      nextNik,
      resolvedSchool.sekolah,
      resolvedSchool.sekolah_id,
      mata_pelajaran?.trim() || null,
      no_hp?.trim() || null,
      alamat?.trim() || null,
      fotoUrl,
      user.id
    ).run();

    if (uploadedNewPhoto && previousFotoUrl && previousFotoUrl !== fotoUrl) {
      const oldKey = extractInternalProfilePhotoKey(previousFotoUrl);
      if (oldKey) {
        await deleteFile(c.env, oldKey).catch(() => {});
      }
    }

    invalidateSessionUserCache(sessionId);

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'USER_PROFILE_UPDATE',
      entity_type: 'users',
      entity_id: user.id,
      details: { nama: nama.trim(), nip: nip?.trim() || null, sekolah: resolvedSchool.sekolah, photo_updated: uploadedNewPhoto },
      ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For') || 'unknown',
      user_agent: c.req.header('User-Agent') || 'unknown'
    });

    // Get updated user (with pre-0045 fallback if role_extended column absent)
    let updatedUser: any;
    try {
      updatedUser = await c.env.DB.prepare(`
        SELECT id, nama, email, COALESCE(role_extended, role_label, role) as role, nip, nik, sekolah, mata_pelajaran, no_hp, alamat, foto_url
        FROM users WHERE id = ?
      `).bind(user.id).first();
    } catch {
      updatedUser = await c.env.DB.prepare(`
        SELECT id, nama, email, COALESCE(role_label, role) as role, nip, nik, sekolah, mata_pelajaran, no_hp, alamat, foto_url
        FROM users WHERE id = ?
      `).bind(user.id).first();
    }

    return successResponse(c, updatedUser, 'Profil berhasil diperbarui');
  } catch (e: any) {
    console.error('Update profile error:', e);
    return Errors.internal(c);
  }
});

// Legacy role mutation route disabled — role changes MUST go through /api/admin/users/:id/role
// (which enforces super_admin protection, last-admin guard, role_extended sync, and atomic audit logs).
guru.put('/:id/role', async (c) => {
  return Errors.forbidden(c, 'Perubahan peran hanya dapat dilakukan melalui Panel Kontrol Admin (/api/admin/users/:id/role)');
});

export default guru;
