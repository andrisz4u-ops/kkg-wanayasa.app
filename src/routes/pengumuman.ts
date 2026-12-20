import { Hono } from 'hono';
import { getCurrentUser, getCookie, isAdminRole } from '../lib/auth';
import { successResponse, Errors, validateRequired } from '../lib/response';
import type { CreatePengumumanRequest, PengumumanWithAuthor } from '../types';
import { createAnnouncementWithOutbox, drainAnnouncementOutbox } from '../lib/announcement-outbox';

type Bindings = { DB: D1Database };

const pengumuman = new Hono<{ Bindings: Bindings }>();

async function resolvePengumumanUser(c: any): Promise<any> {
  const existing = c.get?.('user');
  if (existing) return existing;
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
  const sessionId = getCookie(c.req.header('Cookie'), 'session') || bearerToken;
  return await getCurrentUser(c.env.DB, sessionId);
}

// Get all pengumuman (public)
pengumuman.get('/', async (c) => {
  try {
    const kategori = c.req.query('kategori') || '';
    const limit = Math.min(parseInt(c.req.query('limit') || '50'), 100);

    let query = `
      SELECT p.*, u.nama as author_name
      FROM pengumuman p
      LEFT JOIN users u ON p.created_by = u.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (kategori) {
      query += ` AND p.kategori = ?`;
      params.push(kategori);
    }

    query += ` ORDER BY p.is_pinned DESC, p.created_at DESC LIMIT ?`;
    params.push(limit);

    const stmt = c.env.DB.prepare(query);
    const results = await stmt.bind(...params).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get pengumuman error:', e);
    return Errors.internal(c);
  }
});

// Create pengumuman (admin only)
pengumuman.post('/', async (c) => {
  const user: any = await resolvePengumumanUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  if (!isAdminRole(user)) {
    return Errors.forbidden(c, 'Hanya admin yang dapat membuat pengumuman');
  }

  try {
    const body = await c.req.json() as CreatePengumumanRequest;

    const validation = validateRequired(body, ['judul', 'isi']);
    if (!validation.valid) {
      return Errors.validation(c, `Field berikut harus diisi: ${validation.missing.join(', ')}`);
    }

    const { judul, isi, kategori, is_pinned } = body;

    // Validate kategori
    const validKategori = ['umum', 'jadwal', 'kegiatan', 'penting'];
    const finalKategori = kategori && validKategori.includes(kategori) ? kategori : 'umum';

    const announcementId = await createAnnouncementWithOutbox(c.env.DB, {
      title: judul,
      body: isi,
      category: finalKategori,
      authorId: Number(user.id),
      pinned: Boolean(is_pinned),
    });

    // Delivery is best-effort for this response. Drain first chunk synchronously;
    // when more than CHUNK_SIZE (40) members exist, schedule remaining chunks via waitUntil
    // so members #41+ still receive notifications automatically.
    let notificationsComplete = false;
    try {
      const firstDrain = await drainAnnouncementOutbox(c.env.DB, announcementId);
      notificationsComplete = Boolean(firstDrain?.complete);
      if (firstDrain && !firstDrain.complete) {
        let execCtx: ExecutionContext | undefined;
        try { execCtx = c.executionCtx; } catch {}
        if (execCtx && typeof execCtx.waitUntil === 'function') {
          execCtx.waitUntil((async () => {
            let step: Awaited<ReturnType<typeof drainAnnouncementOutbox>> = firstDrain;
            let guard = 0;
            while (step && !step.complete && guard < 50) {
              guard++;
              try {
                step = await drainAnnouncementOutbox(c.env.DB, announcementId);
              } catch (loopErr) {
                console.error('Pengumuman background outbox drain paused:', loopErr);
                break;
              }
            }
          })());
        }
      }
    } catch (err) {
      console.error('Pengumuman notification delivery deferred:', err);
    }

    return successResponse(c, {
      id: announcementId,
      judul,
      kategori: finalKategori,
      is_pinned: Boolean(is_pinned),
      notifications_complete: notificationsComplete,
    }, 'Pengumuman berhasil dibuat', 201);
  } catch (e: any) {
    console.error('Create pengumuman error:', e);
    return Errors.internal(c);
  }
});

// Request-driven retry only; matching announcement creation privileges (admin).
pengumuman.post('/:id/notifications/retry', async (c) => {
  const user: any = await resolvePengumumanUser(c);
  if (!user) return Errors.unauthorized(c);
  if (!isAdminRole(user)) return Errors.forbidden(c, 'Hanya admin yang dapat memproses notifikasi pengumuman');

  const id = Number(c.req.param('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return Errors.validation(c, 'ID pengumuman tidak valid');
  try {
    const result = await drainAnnouncementOutbox(c.env.DB, id);
    if (!result) return Errors.notFound(c, 'Outbox pengumuman');
    return successResponse(c, {
      announcement_id: id,
      processed: result.processed,
      complete: result.complete,
    }, result.complete ? 'Notifikasi pengumuman selesai diproses' : 'Sebagian notifikasi masih menunggu pemrosesan');
  } catch (e: any) {
    console.error('Retry pengumuman notification delivery failed:', e);
    return Errors.internal(c);
  }
});

// Get pengumuman detail
pengumuman.get('/:id', async (c) => {
  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID pengumuman tidak valid');
    }

    const result: any = await c.env.DB.prepare(`
      SELECT p.*, u.nama as author_name
      FROM pengumuman p
      LEFT JOIN users u ON p.created_by = u.id
      WHERE p.id = ?
    `).bind(id).first();

    if (!result) {
      return Errors.notFound(c, 'Pengumuman');
    }

    return successResponse(c, result);
  } catch (e: any) {
    console.error('Get pengumuman detail error:', e);
    return Errors.internal(c);
  }
});

// Update pengumuman (admin only)
pengumuman.put('/:id', async (c) => {
  const user: any = await resolvePengumumanUser(c);

  if (!user || !isAdminRole(user)) {
    return Errors.forbidden(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID pengumuman tidak valid');
    }

    const existing: any = await c.env.DB.prepare(
      'SELECT id FROM pengumuman WHERE id = ?'
    ).bind(id).first();

    if (!existing) {
      return Errors.notFound(c, 'Pengumuman');
    }

    const { judul, isi, kategori, is_pinned } = await c.req.json();

    if (!judul || !isi) {
      return Errors.validation(c, 'Judul dan isi harus diisi');
    }

    const validKategori = ['umum', 'jadwal', 'kegiatan', 'penting'];
    const finalKategori = kategori && validKategori.includes(kategori) ? kategori : 'umum';

    await c.env.DB.prepare(`
      UPDATE pengumuman 
      SET judul = ?, isi = ?, kategori = ?, is_pinned = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(judul.trim(), isi.trim(), finalKategori, is_pinned ? 1 : 0, id).run();

    return successResponse(c, { id: Number(id) }, 'Pengumuman berhasil diperbarui');
  } catch (e: any) {
    console.error('Update pengumuman error:', e);
    return Errors.internal(c);
  }
});

// Delete pengumuman (admin only)
pengumuman.delete('/:id', async (c) => {
  const user: any = await resolvePengumumanUser(c);

  if (!user || !isAdminRole(user)) {
    return Errors.forbidden(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID pengumuman tidak valid');
    }

    const existing: any = await c.env.DB.prepare(
      'SELECT id FROM pengumuman WHERE id = ?'
    ).bind(id).first();

    if (!existing) {
      return Errors.notFound(c, 'Pengumuman');
    }

    await c.env.DB.prepare('DELETE FROM pengumuman WHERE id = ?').bind(id).run();

    return successResponse(c, null, 'Pengumuman berhasil dihapus');
  } catch (e: any) {
    console.error('Delete pengumuman error:', e);
    return Errors.internal(c);
  }
});

export default pengumuman;
