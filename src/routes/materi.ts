import { Hono } from 'hono';
import { getCurrentUser, getCookie, isAdminRole } from '../lib/auth';
import { successResponse, Errors, errorResponse, ErrorCodes } from '../lib/response';
import type { CreateMateriRequest, MateriWithUploader } from '../types';

import { deleteFile, StorageBindings, validateAndNormalizeUpload } from '../lib/storage';
import {
  createObjectKey,
  isManagedObjectKey,
  removeFileMetadata,
  saveFileMetadata,
  validateUpload,
} from '../lib/file-ownership';
import { MULTIPART_OVERHEAD_LIMIT, parseBoundedMultipart } from '../lib/multipart';
import { UPLOAD_CONFIG } from '../lib/upload';
import { DEFAULT_TENANT_ID } from '../lib/tenant';
import { createBulkNotifications } from '../lib/notification';

type Bindings = {
  DB: D1Database;
} & StorageBindings;

const materi = new Hono<{ Bindings: Bindings }>();

async function requireMateriUser(c: any) {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);
  return user;
}

// Get all materi (authenticated, tenant-scoped)
materi.get('/', async (c) => {
  const user = await requireMateriUser(c);
  if (!user) return Errors.unauthorized(c, 'Silakan login untuk mengakses Pustaka Materi');
  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const jenis = c.req.query('jenis') || '';
    const jenjang = c.req.query('jenjang') || '';
    const search = c.req.query('search') || '';
    const kategori = c.req.query('kategori') || '';

    let query = `
      SELECT m.*, u.nama as uploader_name,
             AVG(r.rating) as avg_rating,
             COUNT(r.id) as total_reviews
      FROM materi m
      LEFT JOIN users u ON m.uploaded_by = u.id
      LEFT JOIN materi_reviews r ON m.id = r.materi_id
      WHERE COALESCE(m.tenant_id, ?) = ?
    `;
    const params: any[] = [DEFAULT_TENANT_ID, tenantId];

    if (jenis) {
      query += ` AND m.jenis = ?`;
      params.push(jenis);
    }
    if (jenjang) {
      query += ` AND m.jenjang = ?`;
      params.push(jenjang);
    }
    if (kategori) {
      query += ` AND m.kategori LIKE ?`;
      params.push(`%${kategori}%`);
    }
    if (search) {
      query += ` AND (m.judul LIKE ? OR m.deskripsi LIKE ? OR m.kategori LIKE ? OR m.file_name LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ` GROUP BY m.id ORDER BY m.created_at DESC LIMIT 100`;

    const stmt = c.env.DB.prepare(query);
    const results = await stmt.bind(...params).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get materi error:', e);
    return Errors.internal(c);
  }
});

// Upload materi (stream-bounded multipart, UUID managed key, file_ownership & R2 rollback)
materi.post('/', async (c) => {
  const user = await requireMateriUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const contentLengthHeader = c.req.header('content-length');
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : NaN;
    if (Number.isFinite(contentLength) && contentLength > UPLOAD_CONFIG.maxFileSize + MULTIPART_OVERHEAD_LIMIT) {
      return errorResponse(c, ErrorCodes.VALIDATION_ERROR, `Ukuran file maksimal ${UPLOAD_CONFIG.maxFileSizeFormatted}`, 413);
    }

    let form: FormData;
    try {
      form = await parseBoundedMultipart(c.req.raw, UPLOAD_CONFIG.maxFileSize);
    } catch (parseError) {
      if (parseError instanceof RangeError) {
        return errorResponse(c, ErrorCodes.VALIDATION_ERROR, `Ukuran file maksimal ${UPLOAD_CONFIG.maxFileSizeFormatted}`, 413);
      }
      if (parseError instanceof TypeError) {
        return Errors.validation(c, 'Format upload multipart tidak valid');
      }
      throw parseError;
    }

    const judul = String(form.get('judul') ?? '');
    const deskripsi = String(form.get('deskripsi') ?? '');
    const kategori = String(form.get('kategori') ?? '');
    const jenjang = String(form.get('jenjang') ?? '');
    const jenis = String(form.get('jenis') ?? '');
    const fileUrlInput = String(form.get('file_url') ?? '');
    const rawFile = form.get('file');
    const file = rawFile instanceof File && rawFile.name ? rawFile : null;

    if (!judul.trim()) {
      return Errors.validation(c, 'Judul materi harus diisi');
    }

    // Validate jenjang if provided
    const validJenjang = ['SD', 'Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6', 'Lainnya'];
    if (jenjang && !validJenjang.includes(jenjang)) {
      return Errors.validation(c, 'Jenjang/Kelas tidak valid');
    }

    // Validate jenis if provided
    const validJenis = ['RPP', 'Modul', 'Silabus', 'Media Ajar', 'Soal', 'Lainnya'];
    if (jenis && !validJenis.includes(jenis)) {
      return Errors.validation(c, 'Jenis materi tidak valid');
    }

    let finalFileUrl: string | null = null;
    let finalFileKey: string | null = null;
    let finalFileName: string | null = null;
    let fileSize: number = 0;
    let storageEnv: StorageBindings | null = null;
    let uploadedManagedKey: string | null = null;

    // 1. Prioritas 1: Upload File Fisik (via R2 managed UUID key + file_ownership)
    if (file) {
      if (file.size > UPLOAD_CONFIG.maxFileSize) {
        return Errors.validation(c, `Ukuran file maksimal ${UPLOAD_CONFIG.maxFileSizeFormatted}`);
      }

      const fileBytes = new Uint8Array(await file.arrayBuffer());
      const validated = validateAndNormalizeUpload(file, fileBytes, validateUpload);
      if (validated.error) {
        return Errors.validation(c, validated.error);
      }

      const resolvedStorage = await import('../lib/storage').then(m => m.resolveStorageConfig(c.env.DB, c.env));
      storageEnv = resolvedStorage;
      const r2Bucket = resolvedStorage.STORAGE;
      if (!r2Bucket) {
        return Errors.internal(c, 'Storage tidak dikonfigurasi (R2 missing)');
      }

      const key = createObjectKey();
      const mimeType = validated.contentType;
      const safeFileName = validated.filename;
      await r2Bucket.put(key, fileBytes, {
        httpMetadata: {
          contentType: mimeType,
          cacheControl: 'private, no-store',
        },
      });
      uploadedManagedKey = key;

      try {
        await saveFileMetadata(c.env.DB, {
          key,
          ownerId: Number(user.id),
          tenantId,
          visibility: 'private',
          contentType: mimeType,
          size: fileBytes.byteLength,
          filename: safeFileName,
        });
      } catch (metaErr) {
        await r2Bucket.delete(key).catch(() => {});
        throw metaErr;
      }

      finalFileKey = key;
      finalFileUrl = `/api/files/${key}`;
      finalFileName = safeFileName;
      fileSize = fileBytes.byteLength;
    }
    // 2. Prioritas 2: External URL (jika tidak ada file fisik)
    else if (fileUrlInput) {
      if (!fileUrlInput.match(/^https?:\/\//)) {
        return Errors.validation(c, 'URL file harus dimulai dengan http:// atau https://');
      }
      finalFileUrl = fileUrlInput;
    }

    // Insert to DB (roll back R2 object & file_ownership if INSERT fails)
    let result: any;
    try {
      result = await c.env.DB.prepare(`
        INSERT INTO materi (judul, deskripsi, kategori, jenjang, jenis, file_url, file_key, file_name, file_size, uploaded_by, tenant_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        judul.trim(),
        deskripsi ? deskripsi.trim() : null,
        kategori ? kategori.trim() : null,
        jenjang || null,
        jenis || null,
        finalFileUrl,
        finalFileKey,
        finalFileName,
        fileSize,
        user.id,
        tenantId
      ).run();
    } catch (insertErr) {
      if (uploadedManagedKey && storageEnv?.STORAGE) {
        await storageEnv.STORAGE.delete(uploadedManagedKey).catch(() => {});
        await removeFileMetadata(c.env.DB, uploadedManagedKey).catch(() => {});
      }
      throw insertErr;
    }

    // Notify active & approved users within the same tenant only
    try {
      const { results } = await c.env.DB.prepare(`
        SELECT id FROM users
        WHERE id != ?
          AND (is_active = 1 OR is_active IS NULL)
          AND is_approved = 1
          AND COALESCE(tenant_id, ?) = ?
      `).bind(user.id, DEFAULT_TENANT_ID, tenantId).all();
      const recipientIds = results.map((u: any) => u.id as number);

      if (recipientIds.length > 0) {
        await createBulkNotifications(
          c.env.DB,
          recipientIds,
          'Materi Baru 📚',
          `"${judul.trim()}" (${jenjang || 'Umum'}) baru saja ditambahkan oleh ${user.nama}.`,
          'info',
          '/materi'
        );
      }
    } catch (notifError) {
      console.error('Failed to send notifications:', notifError);
    }

    return successResponse(c, {
      id: result.meta.last_row_id,
      judul: judul.trim(),
      file_url: finalFileUrl
    }, 'Materi berhasil diupload', 201);

  } catch (e: any) {
    console.error('Upload materi error:', e);
    return Errors.internal(c, e.message);
  }
});


// Get materi detail (authenticated, tenant-scoped)
materi.get('/:id', async (c) => {
  const user = await requireMateriUser(c);
  if (!user) return Errors.unauthorized(c, 'Silakan login untuk mengakses detail materi');
  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    const result: any = await c.env.DB.prepare(`
      SELECT m.*, u.nama as uploader_name,
             AVG(r.rating) as avg_rating,
             COUNT(r.id) as total_reviews
      FROM materi m
      LEFT JOIN users u ON m.uploaded_by = u.id
      LEFT JOIN materi_reviews r ON m.id = r.materi_id
      WHERE m.id = ? AND COALESCE(m.tenant_id, ?) = ?
      GROUP BY m.id
    `).bind(id, DEFAULT_TENANT_ID, tenantId).first();

    if (!result) {
      return Errors.notFound(c, 'Materi');
    }

    return successResponse(c, result);
  } catch (e: any) {
    console.error('Get materi detail error:', e);
    return Errors.internal(c);
  }
});

// Update materi (owner or admin, tenant-scoped)
materi.put('/:id', async (c) => {
  const user = await requireMateriUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }
  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const id = c.req.param('id');
    let body: any = {};
    try {
      body = await c.req.json();
    } catch (e) {
      body = await c.req.parseBody();
    }

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    const existing: any = await c.env.DB.prepare(
      'SELECT id, uploaded_by FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(id, DEFAULT_TENANT_ID, tenantId).first();

    if (!existing) {
      return Errors.notFound(c, 'Materi');
    }

    if (existing.uploaded_by !== user.id && !isAdminRole(user)) {
      return Errors.forbidden(c, 'Anda tidak memiliki akses untuk mengedit materi ini');
    }

    const judul = body.judul as string;
    const deskripsi = body.deskripsi as string;
    const kategori = body.kategori as string;
    const jenjang = body.jenjang as string;
    const jenis = body.jenis as string;

    if (!judul) {
      return Errors.validation(c, 'Judul materi harus diisi');
    }

    const validJenjang = ['SD', 'Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6', 'Lainnya'];
    if (jenjang && !validJenjang.includes(jenjang)) {
      return Errors.validation(c, 'Jenjang/Kelas tidak valid');
    }

    const validJenis = ['RPP', 'Modul', 'Silabus', 'Media Ajar', 'Soal', 'Lainnya'];
    if (jenis && !validJenis.includes(jenis)) {
      return Errors.validation(c, 'Jenis materi tidak valid');
    }

    await c.env.DB.prepare(`
        UPDATE materi 
        SET judul = ?, deskripsi = ?, kategori = ?, jenjang = ?, jenis = ?
        WHERE id = ? AND COALESCE(tenant_id, ?) = ?
    `).bind(
      judul.trim(),
      deskripsi?.trim() || null,
      kategori?.trim() || null,
      jenjang || null,
      jenis || null,
      id,
      DEFAULT_TENANT_ID,
      tenantId
    ).run();

    return successResponse(c, { id }, 'Materi berhasil diperbarui');
  } catch (e: any) {
    console.error('Update materi error:', e);
    return Errors.internal(c);
  }
});

// Increment download count (authenticated, tenant-scoped)
materi.post('/:id/download', async (c) => {
  const user = await requireMateriUser(c);
  if (!user) return Errors.unauthorized(c);
  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    const updateRes = await c.env.DB.prepare(`
      UPDATE materi SET download_count = download_count + 1
      WHERE id = ? AND COALESCE(tenant_id, ?) = ?
    `).bind(id, DEFAULT_TENANT_ID, tenantId).run();

    if (!updateRes.meta?.changes) {
      return Errors.notFound(c, 'Materi');
    }

    const updated: any = await c.env.DB.prepare(
      'SELECT download_count FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(id, DEFAULT_TENANT_ID, tenantId).first();

    return successResponse(c, {
      id: Number(id),
      download_count: Number(updated?.download_count || 0),
    }, 'Download count updated');
  } catch (e: any) {
    console.error('Update download count error:', e);
    return Errors.internal(c);
  }
});

// Delete materi (owner or admin, tenant-scoped)
materi.delete('/:id', async (c) => {
  const user = await requireMateriUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }
  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    const existing: any = await c.env.DB.prepare(
      'SELECT id, uploaded_by, file_key FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(id, DEFAULT_TENANT_ID, tenantId).first();

    if (!existing) {
      return Errors.notFound(c, 'Materi');
    }

    // Check ownership or admin
    if (existing.uploaded_by !== user.id && !isAdminRole(user)) {
      return Errors.forbidden(c, 'Anda tidak memiliki akses untuk menghapus materi ini');
    }

    // Delete from storage & managed file_ownership if key exists
    if (existing.file_key) {
      const storageEnv = await import('../lib/storage').then(m => m.resolveStorageConfig(c.env.DB, c.env));
      await deleteFile(storageEnv, existing.file_key);
      if (isManagedObjectKey(existing.file_key)) {
        await removeFileMetadata(c.env.DB, existing.file_key).catch(() => {});
      }
    }

    await c.env.DB.prepare('DELETE FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?')
      .bind(id, DEFAULT_TENANT_ID, tenantId).run();

    return successResponse(c, null, 'Materi berhasil dihapus');
  } catch (e: any) {
    console.error('Delete materi error:', e);
    return Errors.internal(c);
  }
});

// ============================================
// Rating & Review Endpoints
// ============================================

// Get reviews for a materi (authenticated, tenant-scoped)
materi.get('/:id/reviews', async (c) => {
  const user = await requireMateriUser(c);
  if (!user) return Errors.unauthorized(c);
  const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    const materiId = Number(id);
    const parentMateri = await c.env.DB.prepare(
      'SELECT id FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(materiId, DEFAULT_TENANT_ID, tenantId).first();
    if (!parentMateri) {
      return Errors.notFound(c, 'Materi');
    }

    const results = await c.env.DB.prepare(`
      SELECT r.id, r.materi_id, r.user_id, r.rating, r.comment, r.comment as komentar, r.created_at, u.nama as user_name
      FROM materi_reviews r
      JOIN users u ON r.user_id = u.id
      WHERE r.materi_id = ?
      ORDER BY r.created_at DESC
    `).bind(materiId).all();

    // Get summary stats
    const stats = await c.env.DB.prepare(`
      SELECT 
        AVG(rating) as avg_rating,
        COUNT(*) as total_reviews,
        SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) as stars_5,
        SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) as stars_4,
        SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) as stars_3,
        SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) as stars_2,
        SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) as stars_1
      FROM materi_reviews WHERE materi_id = ?
    `).bind(materiId).first();

    return successResponse(c, {
      reviews: results.results,
      stats: {
        avgRating: Math.round((stats as any)?.avg_rating * 10) / 10 || 0,
        totalReviews: (stats as any)?.total_reviews || 0,
        distribution: {
          5: (stats as any)?.stars_5 || 0,
          4: (stats as any)?.stars_4 || 0,
          3: (stats as any)?.stars_3 || 0,
          2: (stats as any)?.stars_2 || 0,
          1: (stats as any)?.stars_1 || 0
        }
      }
    });
  } catch (e: any) {
    console.error('Get reviews error:', e);
    return Errors.internal(c, e.message || String(e));
  }
});

// Add or update review
materi.post('/:id/reviews', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const id = c.req.param('id');
    const { rating, komentar } = await c.req.json();

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    if (!rating || rating < 1 || rating > 5) {
      return Errors.validation(c, 'Rating harus antara 1-5');
    }

    // Check if materi exists in user's tenant
    const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);
    const materiId = Number(id);
    const materiRow = await c.env.DB.prepare(
      'SELECT id FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(materiId, DEFAULT_TENANT_ID, tenantId).first();
    if (!materiRow) {
      return Errors.notFound(c, 'Materi');
    }

    // Check if user already reviewed
    const existing = await c.env.DB.prepare(
      'SELECT id FROM materi_reviews WHERE materi_id = ? AND user_id = ?'
    ).bind(materiId, user.id).first();

    const commentText = (komentar ?? '').trim() || null;

    if (existing) {
      // Update existing review (schema uses `comment` from 0002_enhancements.sql)
      await c.env.DB.prepare(`
        UPDATE materi_reviews
        SET rating = ?, comment = ?
        WHERE id = ?
      `).bind(rating, commentText, (existing as any).id).run();

      return successResponse(c, { updated: true }, 'Review berhasil diperbarui');
    }

    // Insert new review
    const result = await c.env.DB.prepare(`
      INSERT INTO materi_reviews (materi_id, user_id, rating, comment)
      VALUES (?, ?, ?, ?)
    `).bind(materiId, user.id, rating, commentText).run();

    return successResponse(c, {
      id: result.meta.last_row_id,
      rating,
      komentar
    }, 'Review berhasil ditambahkan', 201);
  } catch (e: any) {
    console.error('Add review error:', e);
    return Errors.internal(c, e.message || String(e));
  }
});

// Delete review
materi.delete('/:id/reviews', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID materi tidak valid');
    }

    // Delete user's own review within tenant
    const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);
    const materiId = Number(id);
    const parentMateri = await c.env.DB.prepare(
      'SELECT id FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(materiId, DEFAULT_TENANT_ID, tenantId).first();
    if (!parentMateri) {
      return Errors.notFound(c, 'Materi');
    }
    await c.env.DB.prepare(
      'DELETE FROM materi_reviews WHERE materi_id = ? AND user_id = ?'
    ).bind(materiId, user.id).run();

    return successResponse(c, null, 'Review berhasil dihapus');
  } catch (e: any) {
    console.error('Delete review error:', e);
    return Errors.internal(c, e.message || String(e));
  }
});

// Get user's review for a materi
materi.get('/:id/my-review', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const id = c.req.param('id');
    const materiId = Number(id);
    const tenantId = String(user.tenant_id || DEFAULT_TENANT_ID);
    const parentMateri = await c.env.DB.prepare(
      'SELECT id FROM materi WHERE id = ? AND COALESCE(tenant_id, ?) = ?'
    ).bind(materiId, DEFAULT_TENANT_ID, tenantId).first();
    if (!parentMateri) {
      return Errors.notFound(c, 'Materi');
    }

    const review = await c.env.DB.prepare(
      'SELECT id, materi_id, user_id, rating, comment, comment as komentar, created_at FROM materi_reviews WHERE materi_id = ? AND user_id = ?'
    ).bind(materiId, user.id).first();

    return successResponse(c, review || null);
  } catch (e: any) {
    console.error('Get my review error:', e);
    return Errors.internal(c, e.message || String(e));
  }
});

export default materi;
