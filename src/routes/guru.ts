import { Hono } from 'hono';
import { getCurrentUser, getCookie, isAdminRole } from '../lib/auth';
import { successResponse, Errors, validateRequired } from '../lib/response';
import type { User, UserPublic } from '../types';

import { validateUpload } from '../lib/file-ownership';
import { uploadFile, deleteFile, StorageBindings } from '../lib/storage';
import { resolveProfileSchool } from '../lib/profile-school-resolver';

type Bindings = {
  DB: D1Database;
} & StorageBindings;

const guru = new Hono<{ Bindings: Bindings }>();
const publicColumns = 'id, nama, role, sekolah, mata_pelajaran, foto_url';
const memberColumns = 'id, nama, email, role, nip, sekolah, mata_pelajaran, no_hp, foto_url';

// Get all guru (public)
guru.get('/', async (c) => {
  try {
    const search = c.req.query('search') || '';
    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);
    const isLoggedIn = !!user;

    // Smart Privacy: Hide sensitive data for public users
    const columns = isLoggedIn ? memberColumns : publicColumns;

    let query = `SELECT ${columns} FROM users WHERE 1=1`;
    const params: any[] = [];

    if (search) {
      const searchTerm = `%${search}%`;
      // Public search fields
      let searchConditions = `(nama LIKE ? OR sekolah LIKE ? OR mata_pelajaran LIKE ?`;
      params.push(searchTerm, searchTerm, searchTerm);

      // Authenticated search fields (NIP, Phone)
      if (isLoggedIn) {
        searchConditions += ` OR nip LIKE ? OR no_hp LIKE ?`;
        params.push(searchTerm, searchTerm);
      }

      searchConditions += `)`;
      query += ` AND ${searchConditions}`;
    }

    query += ` ORDER BY nama ASC LIMIT 100`;

    const stmt = c.env.DB.prepare(query);
    const results = params.length > 0
      ? await stmt.bind(...params).all()
      : await stmt.all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get guru error:', e);
    return Errors.internal(c);
  }
});

// Get summary stats & sample avatars for public landing page (non-blocking, fast)
guru.get('/public-summary', async (c) => {
  try {
    const totalCount: any = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM users WHERE (is_active = 1 OR is_active IS NULL)'
    ).first();

    const sampleMembers = await c.env.DB.prepare(
      'SELECT id, nama, foto_url FROM users WHERE (is_active = 1 OR is_active IS NULL) ORDER BY id ASC LIMIT 4'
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

// Get guru by ID
guru.get('/:id', async (c) => {
  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID guru tidak valid');
    }

    const sessionId = getCookie(c.req.header('Cookie'), 'session');
    const user = await getCurrentUser(c.env.DB, sessionId);
    const columns = `id, nama, COALESCE(role_label, role) AS role, sekolah, mata_pelajaran, foto_url${user ? ', email, nip, no_hp' : ''}`;
    const result: any = await c.env.DB.prepare(`
      SELECT ${columns}, created_at
      FROM users WHERE id = ?
    `).bind(id).first();

    if (!result) {
      return Errors.notFound(c, 'Guru');
    }

    return successResponse(c, result);
  } catch (e: any) {
    console.error('Get guru detail error:', e);
    return Errors.internal(c);
  }
});

// Update profile (self only)
guru.put('/profile', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const body: any = await c.req.parseBody();
    const nama = body.nama as string;
    const nip = body.nip as string;
    const sekolah = body.sekolah as string;
    const mata_pelajaran = body.mata_pelajaran as string;
    const no_hp = body.no_hp as string;
    const alamat = body.alamat as string;
    const foto = body.foto as File;

    if (!nama || nama.trim().length < 2) {
      return Errors.validation(c, 'Nama minimal 2 karakter');
    }

    let fotoUrl = user.foto_url ?? null;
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
    }

    await c.env.DB.prepare(`
      UPDATE users 
      SET nama = ?, nip = ?, sekolah = ?, sekolah_id = ?, mata_pelajaran = ?, no_hp = ?, alamat = ?, foto_url = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(
      nama.trim(),
      nip?.trim() || null,
      resolvedSchool.sekolah,
      resolvedSchool.sekolah_id,
      mata_pelajaran?.trim() || null,
      no_hp?.trim() || null,
      alamat?.trim() || null,
      fotoUrl,
      user.id
    ).run();

    // Get updated user
    const updatedUser: any = await c.env.DB.prepare(`
      SELECT id, nama, email, COALESCE(role_label, role) as role, nip, sekolah, mata_pelajaran, no_hp, foto_url
      FROM users WHERE id = ?
    `).bind(user.id).first();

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
