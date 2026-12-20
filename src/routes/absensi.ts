import { Hono } from 'hono';
import { getCurrentUser, getCookie } from '../lib/auth';
import { successResponse, Errors, validateRequired } from '../lib/response';
import type { CreateKegiatanRequest, Kegiatan, AbsensiWithUser } from '../types';
import { requireSession } from '../lib/session-middleware';
import { attendanceSummary, csvCell } from '../lib/attendance-summary';
import { hasPermission, PERMISSIONS } from '../lib/permissions';
import { createAuditLog } from '../lib/audit';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import type { AppBindings } from '../types/env';

const VALID_CERT_THEMES = ['classic_navy', 'merdeka_teal', 'modern_charcoal'] as const;
const DEFAULT_JENIS_KEGIATAN = 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)';

function getEffectiveRole(user: any): string {
  return String(user?.role_extended || user?.role_label || user?.role || '').toLowerCase();
}

function validateAndNormalizeMateriStruktur(
  raw: unknown,
  alokasiJp: number
): { ok: true; serialized: string | null } | { ok: false; message: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, serialized: null };
  }

  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, serialized: null };
    try {
      list = JSON.parse(trimmed);
    } catch {
      return { ok: false, message: 'Format materi_struktur harus berupa JSON array yang valid' };
    }
  }

  if (!Array.isArray(list)) {
    return { ok: false, message: 'materi_struktur harus berupa daftar (array) materi' };
  }

  if (list.length === 0) {
    return { ok: true, serialized: null };
  }

  if (list.length > 50) {
    return { ok: false, message: 'Maksimal 50 baris materi dalam struktur materi' };
  }

  const normalized: Array<{ materi: string; narasumber?: string; jp: number }> = [];
  let sumJp = 0;

  for (let i = 0; i < list.length; i++) {
    const item: any = list[i];
    if (!item || typeof item !== 'object') {
      return { ok: false, message: `Baris materi ke-${i + 1} tidak valid` };
    }
    const materi = typeof item.materi === 'string' ? item.materi.trim() : '';
    if (!materi) {
      return { ok: false, message: `Judul materi pada baris ke-${i + 1} wajib diisi` };
    }
    if (materi.length > 300) {
      return { ok: false, message: `Judul materi pada baris ke-${i + 1} maksimal 300 karakter` };
    }
    const jpNum = Number(item.jp);
    if (!Number.isInteger(jpNum) || jpNum < 1 || jpNum > 120) {
      return { ok: false, message: `Alokasi JP pada materi baris ke-${i + 1} harus bilangan bulat minimal 1` };
    }
    const narasumber = typeof item.narasumber === 'string' ? item.narasumber.trim().slice(0, 150) : '';
    normalized.push(narasumber ? { materi, narasumber, jp: jpNum } : { materi, jp: jpNum });
    sumJp += jpNum;
  }

  if (sumJp !== alokasiJp) {
    return {
      ok: false,
      message: `Total JP pada struktur materi (${sumJp} JP) wajib sama dengan alokasi JP kegiatan (${alokasiJp} JP)`
    };
  }

  return { ok: true, serialized: JSON.stringify(normalized) };
}

function canManageKegiatan(user: any): boolean {
  const role = getEffectiveRole(user);
  return role === 'admin' || role === 'super_admin' || hasPermission(role, PERMISSIONS.KEGIATAN_MANAGE);
}

function isStrictAdmin(user: any): boolean {
  const role = getEffectiveRole(user);
  return role === 'admin' || role === 'super_admin';
}

const absensi = new Hono<{ Bindings: AppBindings; Variables: { user: any } }>();
absensi.use('/kegiatan/:id/absensi', requireSession);
absensi.use('/rekap', requireSession);
absensi.use('/rekap/*', requireSession);
absensi.use('/export/*', requireSession);

// Get all kegiatan (authenticated members only — protects internal meeting details & signer NIPs)
absensi.get('/kegiatan', requireSession, async (c) => {
  try {
    const results = await c.env.DB.prepare(`
      SELECT k.*, u.nama as created_by_name
      FROM kegiatan k
      LEFT JOIN users u ON k.created_by = u.id
      ORDER BY k.tanggal DESC, k.waktu_mulai DESC
      LIMIT 100
    `).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get kegiatan error:', e);
    return Errors.internal(c);
  }
});

// Create kegiatan (admin only)
absensi.post('/kegiatan', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  if (!canManageKegiatan(user)) {
    return Errors.forbidden(c, 'Hanya admin atau operator yang dapat membuat kegiatan');
  }

  try {
    const body = await c.req.json() as CreateKegiatanRequest;

    const validation = validateRequired(body, ['nama_kegiatan', 'tanggal']);
    if (!validation.valid) {
      return Errors.validation(c, `Field berikut harus diisi: ${validation.missing.join(', ')}`);
    }

    const {
      nama_kegiatan,
      tanggal,
      waktu_mulai,
      waktu_selesai,
      tempat,
      deskripsi,
      alokasi_jp,
      narasumber,
      jenis_kegiatan,
      nomor_surat_prefix,
      cert_theme,
      materi_struktur
    } = body as any;

    // Validate date format
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return Errors.validation(c, 'Format tanggal tidak valid (gunakan YYYY-MM-DD)');
    }

    let parsedJp = 4;
    if (alokasi_jp !== undefined && alokasi_jp !== null && alokasi_jp !== '') {
      const n = Number(alokasi_jp);
      if (!Number.isInteger(n) || n < 1 || n > 120) {
        return Errors.validation(c, 'Alokasi JP harus berupa bilangan bulat antara 1 hingga 120');
      }
      parsedJp = n;
    }

    const cleanTheme = cert_theme === undefined || cert_theme === null || cert_theme === ''
      ? 'classic_navy'
      : String(cert_theme).trim();
    if (!VALID_CERT_THEMES.includes(cleanTheme as any)) {
      return Errors.validation(c, `Tema sertifikat tidak valid. Gunakan: ${VALID_CERT_THEMES.join(', ')}`);
    }

    const cleanJenis = typeof jenis_kegiatan === 'string' && jenis_kegiatan.trim()
      ? jenis_kegiatan.trim().slice(0, 160)
      : DEFAULT_JENIS_KEGIATAN;
    const cleanPrefix = typeof nomor_surat_prefix === 'string' && nomor_surat_prefix.trim()
      ? nomor_surat_prefix.trim().slice(0, 40)
      : '421.2';

    const materiCheck = validateAndNormalizeMateriStruktur(materi_struktur, parsedJp);
    if (!materiCheck.ok) {
      return Errors.validation(c, materiCheck.message);
    }

    let result: any;
    try {
      result = await c.env.DB.prepare(`
        INSERT INTO kegiatan (
          nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi, created_by,
          alokasi_jp, narasumber, materi_struktur, nomor_surat_prefix, jenis_kegiatan, cert_theme, approval_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')
      `).bind(
        nama_kegiatan.trim(),
        tanggal,
        waktu_mulai?.trim() || null,
        waktu_selesai?.trim() || null,
        tempat?.trim() || null,
        deskripsi?.trim() || null,
        user.id,
        parsedJp,
        narasumber?.trim() || null,
        materiCheck.serialized,
        cleanPrefix,
        cleanJenis,
        cleanTheme
      ).run();
    } catch (insertErr: any) {
      const msg = String(insertErr?.message || insertErr);
      if (!msg.includes('no such column')) throw insertErr;
      result = await c.env.DB.prepare(`
        INSERT INTO kegiatan (nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi, created_by, alokasi_jp, narasumber, materi_struktur, nomor_surat_prefix)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        nama_kegiatan.trim(),
        tanggal,
        waktu_mulai?.trim() || null,
        waktu_selesai?.trim() || null,
        tempat?.trim() || null,
        deskripsi?.trim() || null,
        user.id,
        parsedJp,
        narasumber?.trim() || null,
        materiCheck.serialized,
        cleanPrefix
      ).run();
    }

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'KEGIATAN_CREATE',
      entity_type: 'kegiatan',
      entity_id: Number(result.meta.last_row_id),
      details: { nama_kegiatan: nama_kegiatan.trim(), tanggal, alokasi_jp: parsedJp, jenis_kegiatan: cleanJenis, cert_theme: cleanTheme },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      id: result.meta.last_row_id,
      nama_kegiatan: nama_kegiatan.trim(),
      tanggal,
      alokasi_jp: parsedJp,
      jenis_kegiatan: cleanJenis,
      nomor_surat_prefix: cleanPrefix,
      cert_theme: cleanTheme,
      materi_struktur: materiCheck.serialized
    }, 'Kegiatan berhasil dibuat', 201);
  } catch (e: any) {
    console.error('Create kegiatan error:', e);
    return Errors.internal(c);
  }
});

// Update kegiatan (admin/operator/ketua_kkg via canManageKegiatan; blocked if locked/signed/certified)
absensi.put('/kegiatan/:id', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  if (!canManageKegiatan(user)) {
    return Errors.forbidden(c, 'Hanya admin, operator, atau Ketua KKG yang dapat mengubah kegiatan');
  }

  try {
    const id = c.req.param('id');
    const idNum = Number(id);
    if (!id || !Number.isInteger(idNum) || idNum <= 0) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    const existing: any = await c.env.DB.prepare('SELECT * FROM kegiatan WHERE id = ?').bind(idNum).first();
    if (!existing) {
      return Errors.notFound(c, 'Kegiatan');
    }

    if (existing.is_locked === 1 || existing.ttd_ketua_at || existing.ttd_pengawas_at) {
      return c.json({
        success: false,
        error: {
          code: 'KEGIATAN_LOCKED',
          message: 'Kegiatan yang sudah dikunci atau ditandatangani tidak dapat diubah.'
        }
      }, 409);
    }

    const issuedCert: any = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM sertifikat_presensi WHERE kegiatan_id = ? AND status = 'terbit' AND nomor_sertifikat NOT LIKE 'DRAFT-%'`
    ).bind(idNum).first().catch(() => ({ cnt: 0 }));

    if ((issuedCert?.cnt || 0) > 0) {
      return c.json({
        success: false,
        error: {
          code: 'HAS_ISSUED_CERTIFICATES',
          message: `Kegiatan tidak dapat diubah karena memiliki ${issuedCert.cnt} sertifikat resmi yang sudah terbit.`
        }
      }, 409);
    }

    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const namaKegiatan = body.nama_kegiatan !== undefined
      ? String(body.nama_kegiatan || '').trim()
      : existing.nama_kegiatan;
    if (!namaKegiatan) {
      return Errors.validation(c, 'Nama kegiatan harus diisi');
    }

    const tanggal = body.tanggal !== undefined
      ? String(body.tanggal || '').trim()
      : existing.tanggal;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return Errors.validation(c, 'Format tanggal tidak valid (gunakan YYYY-MM-DD)');
    }

    let parsedJp = Number(existing.alokasi_jp) || 4;
    if (body.alokasi_jp !== undefined && body.alokasi_jp !== null && body.alokasi_jp !== '') {
      const n = Number(body.alokasi_jp);
      if (!Number.isInteger(n) || n < 1 || n > 120) {
        return Errors.validation(c, 'Alokasi JP harus berupa bilangan bulat antara 1 hingga 120');
      }
      parsedJp = n;
    }

    const cleanTheme = body.cert_theme !== undefined && body.cert_theme !== null && body.cert_theme !== ''
      ? String(body.cert_theme).trim()
      : (existing.cert_theme || 'classic_navy');
    if (!VALID_CERT_THEMES.includes(cleanTheme as any)) {
      return Errors.validation(c, `Tema sertifikat tidak valid. Gunakan: ${VALID_CERT_THEMES.join(', ')}`);
    }

    const cleanJenis = body.jenis_kegiatan !== undefined
      ? (typeof body.jenis_kegiatan === 'string' && body.jenis_kegiatan.trim()
          ? body.jenis_kegiatan.trim().slice(0, 160)
          : DEFAULT_JENIS_KEGIATAN)
      : (existing.jenis_kegiatan || DEFAULT_JENIS_KEGIATAN);

    const cleanPrefix = body.nomor_surat_prefix !== undefined
      ? (typeof body.nomor_surat_prefix === 'string' && body.nomor_surat_prefix.trim()
          ? body.nomor_surat_prefix.trim().slice(0, 40)
          : '421.2')
      : (existing.nomor_surat_prefix || '421.2');

    const rawMateri = body.materi_struktur !== undefined ? body.materi_struktur : existing.materi_struktur;
    const materiCheck = validateAndNormalizeMateriStruktur(rawMateri, parsedJp);
    if (!materiCheck.ok) {
      return Errors.validation(c, materiCheck.message);
    }

    const waktuMulai = body.waktu_mulai !== undefined ? (body.waktu_mulai?.trim() || null) : existing.waktu_mulai;
    const waktuSelesai = body.waktu_selesai !== undefined ? (body.waktu_selesai?.trim() || null) : existing.waktu_selesai;
    const tempat = body.tempat !== undefined ? (body.tempat?.trim() || null) : existing.tempat;
    const deskripsi = body.deskripsi !== undefined ? (body.deskripsi?.trim() || null) : existing.deskripsi;
    const narasumber = body.narasumber !== undefined ? (body.narasumber?.trim() || null) : existing.narasumber;

    try {
      await c.env.DB.prepare(`
        UPDATE kegiatan
        SET nama_kegiatan = ?, tanggal = ?, waktu_mulai = ?, waktu_selesai = ?, tempat = ?, deskripsi = ?,
            alokasi_jp = ?, narasumber = ?, materi_struktur = ?, nomor_surat_prefix = ?,
            jenis_kegiatan = ?, cert_theme = ?
        WHERE id = ?
      `).bind(
        namaKegiatan, tanggal, waktuMulai, waktuSelesai, tempat, deskripsi,
        parsedJp, narasumber, materiCheck.serialized, cleanPrefix,
        cleanJenis, cleanTheme, idNum
      ).run();
    } catch (updErr: any) {
      const msg = String(updErr?.message || updErr);
      if (!msg.includes('no such column')) throw updErr;
      await c.env.DB.prepare(`
        UPDATE kegiatan
        SET nama_kegiatan = ?, tanggal = ?, waktu_mulai = ?, waktu_selesai = ?, tempat = ?, deskripsi = ?,
            alokasi_jp = ?, narasumber = ?, materi_struktur = ?, nomor_surat_prefix = ?
        WHERE id = ?
      `).bind(
        namaKegiatan, tanggal, waktuMulai, waktuSelesai, tempat, deskripsi,
        parsedJp, narasumber, materiCheck.serialized, cleanPrefix, idNum
      ).run();
    }

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'KEGIATAN_UPDATE',
      entity_type: 'kegiatan',
      entity_id: idNum,
      details: { nama_kegiatan: namaKegiatan, tanggal, alokasi_jp: parsedJp, jenis_kegiatan: cleanJenis, cert_theme: cleanTheme },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    const updated = await c.env.DB.prepare('SELECT * FROM kegiatan WHERE id = ?').bind(idNum).first();
    return successResponse(c, updated, 'Kegiatan berhasil diperbarui');
  } catch (e: any) {
    console.error('Update kegiatan error:', e);
    return Errors.internal(c);
  }
});

// Check-in to kegiatan with status support
absensi.post('/checkin', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const body = await c.req.json();
    const { kegiatan_id, keterangan, status = 'hadir', latitude, longitude, qr_data } = body;

    if (!kegiatan_id) {
      return Errors.validation(c, 'ID kegiatan harus diisi');
    }

    // Validate status
    const validStatuses = ['hadir', 'izin', 'sakit'];
    if (!validStatuses.includes(status)) {
      return Errors.validation(c, 'Status tidak valid. Gunakan: hadir, izin, atau sakit');
    }

    // Check if kegiatan exists (graceful fallback if minimal test schema omits tanggal column)
    let kegiatan: any;
    try {
      kegiatan = await c.env.DB.prepare(
        'SELECT id, nama_kegiatan, tanggal, is_locked FROM kegiatan WHERE id = ?'
      ).bind(kegiatan_id).first();
    } catch (colErr: any) {
      if (!String(colErr?.message || '').toLowerCase().includes('no such column')) throw colErr;
      kegiatan = await c.env.DB.prepare(
        'SELECT id, nama_kegiatan, is_locked FROM kegiatan WHERE id = ?'
      ).bind(kegiatan_id).first();
    }

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }
    if (kegiatan.is_locked === 1) return Errors.validation(c, 'Presensi kegiatan ini telah dikunci');

    // Enforce date-window (WIB) or verified QR token for JP-eligible "hadir" self-checkin by regular members
    if (status === 'hadir' && !canManageKegiatan(user) && typeof kegiatan.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(kegiatan.tanggal)) {
      const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
      if (kegiatan.tanggal !== todayWib) {
        let verifiedByQr = false;
        if (qr_data && typeof qr_data === 'string') {
          try {
            const { verifySecureToken } = await import('../lib/qrcode');
            const verification = await verifySecureToken(qr_data, c.env.QR_SIGNING_SECRET);
            verifiedByQr = Boolean(verification.valid && Number(verification.kegiatanId) === Number(kegiatan_id));
          } catch {
            verifiedByQr = false;
          }
        }
        if (!verifiedByQr) {
          return Errors.validation(
            c,
            'Presensi Hadir mandiri hanya dapat dilakukan pada tanggal pelaksanaan kegiatan (WIB) atau melalui pindai QR resmi di lokasi.'
          );
        }
      }
    }

    // Check if already checked in
    const existing: any = await c.env.DB.prepare(
      'SELECT id, status FROM absensi WHERE kegiatan_id = ? AND user_id = ?'
    ).bind(kegiatan_id, user.id).first();

    if (existing) {
      // Update existing record if status changed
      const updateResult = await c.env.DB.prepare(`
        UPDATE absensi SET status = ?, keterangan = ?, waktu_checkin = datetime('now')
        WHERE id = ? AND EXISTS (SELECT 1 FROM kegiatan WHERE id = ? AND COALESCE(is_locked, 0) = 0)
      `).bind(status, keterangan?.trim() || null, existing.id, kegiatan_id).run();

      if (updateResult.meta.changes === 0) return Errors.validation(c, 'Presensi kegiatan ini telah dikunci');

      return successResponse(c, {
        id: existing.id,
        status,
        updated: true
      }, `Status absensi diperbarui menjadi ${status}`);
    }

    // Insert new check-in
    const result = await c.env.DB.prepare(`
      INSERT INTO absensi (kegiatan_id, user_id, keterangan, status, latitude, longitude)
      SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM kegiatan WHERE id = ? AND COALESCE(is_locked, 0) = 0
      )
    `).bind(
      kegiatan_id,
      user.id,
      keterangan?.trim() || null,
      status,
      latitude || null,
      longitude || null,
      kegiatan_id
    ).run();

    if (result.meta.changes === 0) return Errors.validation(c, 'Presensi kegiatan ini telah dikunci');

    return successResponse(c, {
      id: result.meta.last_row_id,
      status,
      waktu_checkin: new Date().toISOString()
    }, status === 'hadir' ? 'Check-in berhasil' : `Status ${status} berhasil dicatat`);
  } catch (e: any) {
    console.error('Checkin error:', e);
    return Errors.internal(c);
  }
});

// Get absensi for a kegiatan
absensi.get('/kegiatan/:id/absensi', async (c) => {
  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    const results = await c.env.DB.prepare(`
      SELECT a.*, u.nama, u.nip, u.sekolah
      FROM absensi a
      JOIN users u ON a.user_id = u.id
      WHERE a.kegiatan_id = ?
      ORDER BY a.waktu_checkin ASC
    `).bind(id).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get absensi error:', e);
    return Errors.internal(c);
  }
});

// Get rekap absensi with status breakdown
absensi.get('/rekap', async (c) => {
  try {
    // Get optional filters
    const startDate = c.req.query('start_date');
    const endDate = c.req.query('end_date');

    const query = attendanceSummary(startDate, endDate);
    const results = await c.env.DB.prepare(query.sql).bind(...query.params).all();

    // Calculate alpha (tidak hadir tanpa keterangan)
    const dataWithAlpha = results.results?.map((row: any) => ({
      ...row,
      total_alpha: Math.max(0, row.total_kegiatan - row.total_tercatat)
    }));

    return successResponse(c, dataWithAlpha);
  } catch (e: any) {
    if (e instanceof RangeError) return Errors.validation(c, e.message);
    console.error('Get rekap error:', e);
    return Errors.internal(c);
  }
});

// Export rekap absensi as CSV
absensi.get('/rekap/export', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user || !canManageKegiatan(user)) {
    return Errors.forbidden(c);
  }

  try {
    const format = c.req.query('format') || 'csv';
    const startDate = c.req.query('start_date');
    const endDate = c.req.query('end_date');

    const query = attendanceSummary(startDate, endDate, true);
    const results = await c.env.DB.prepare(query.sql).bind(...query.params).all();

    if (format === 'csv') {
      // Generate CSV
      const headers = ['Nama', 'NIP', 'Sekolah', 'Hadir', 'Izin', 'Sakit', 'Alpha', 'Total Kegiatan', 'Persentase'];
      const rows = results.results?.map((r: any) => {
        const alpha = Math.max(0, r.total_kegiatan - r.tercatat);
        const percentage = r.total_kegiatan > 0
          ? ((r.hadir / r.total_kegiatan) * 100).toFixed(1) + '%'
          : '0%';
        return [r.nama, r.nip || '', r.sekolah || '', r.hadir, r.izin, r.sakit, alpha, r.total_kegiatan, percentage].map(csvCell).join(',');
      });

      const csv = '\uFEFF' + [headers.join(','), ...(rows || [])].join('\n');

      const dateStr = new Date().toISOString().split('T')[0];

      return new Response(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="rekap_absensi_${dateStr}.csv"`
        }
      });
    }

    // JSON format (for Excel generation on client)
    return successResponse(c, results.results);
  } catch (e: any) {
    if (e instanceof RangeError) return Errors.validation(c, e.message);
    console.error('Export rekap error:', e);
    return Errors.internal(c);
  }
});

// Get detailed absensi per kegiatan for export
absensi.get('/export/detail', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user || !canManageKegiatan(user)) {
    return Errors.forbidden(c);
  }

  try {
    const results = await c.env.DB.prepare(`
      SELECT 
        k.nama_kegiatan,
        k.tanggal,
        u.nama,
        u.nip,
        u.sekolah,
        a.status,
        a.waktu_checkin,
        a.keterangan
      FROM kegiatan k
      LEFT JOIN absensi a ON k.id = a.kegiatan_id
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY k.tanggal DESC, k.nama_kegiatan, u.nama
    `).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Export detail error:', e);
    return Errors.internal(c);
  }
});

// Delete kegiatan (strict admin only; blocked if locked or has issued certificates)
absensi.delete('/kegiatan/:id', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user || !isStrictAdmin(user)) {
    return Errors.forbidden(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    const existing: any = await c.env.DB.prepare(
      'SELECT id, nama_kegiatan, is_locked, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?'
    ).bind(id).first();
    if (!existing) {
      return Errors.notFound(c, 'Kegiatan');
    }

    if (existing.is_locked === 1 || existing.ttd_ketua_at || existing.ttd_pengawas_at) {
      return c.json({
        success: false,
        error: {
          code: 'KEGIATAN_LOCKED',
          message: 'Kegiatan yang sudah dikunci atau ditandatangani tidak dapat dihapus demi menjaga arsip resmi.'
        }
      }, 409);
    }

    const issuedCert: any = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM sertifikat_presensi WHERE kegiatan_id = ? AND status = 'terbit' AND nomor_sertifikat NOT LIKE 'DRAFT-%'`
    ).bind(id).first().catch(() => ({ cnt: 0 }));

    if ((issuedCert?.cnt || 0) > 0) {
      return c.json({
        success: false,
        error: {
          code: 'HAS_ISSUED_CERTIFICATES',
          message: `Kegiatan tidak dapat dihapus karena memiliki ${issuedCert.cnt} sertifikat resmi yang sudah terbit.`
        }
      }, 409);
    }

    await c.env.DB.prepare('DELETE FROM kegiatan WHERE id = ?').bind(id).run();

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'KEGIATAN_DELETE',
      entity_type: 'kegiatan',
      entity_id: Number(id),
      details: { nama_kegiatan: existing.nama_kegiatan },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, null, 'Kegiatan berhasil dihapus');
  } catch (e: any) {
    console.error('Delete kegiatan error:', e);
    return Errors.internal(c);
  }
});

// ============================================
// QR Code Endpoints
// ============================================

// Generate QR code for kegiatan (admin/operator)
absensi.get('/kegiatan/:id/qr', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user || !canManageKegiatan(user)) {
    return Errors.forbidden(c, 'Hanya admin atau operator yang dapat generate QR code');
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    // Check if kegiatan exists
    const kegiatan: any = await c.env.DB.prepare(
      'SELECT id, nama_kegiatan, tanggal FROM kegiatan WHERE id = ?'
    ).bind(id).first();

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    // Get expiry from query param (default 60 minutes)
    const expiryMinutes = parseInt(c.req.query('expiry') || '60', 10);

    // Import QR code generator
    const { generateSecureToken, generateQRCodePNG } = await import('../lib/qrcode');

    // Generate QR data
    const qrData = await generateSecureToken(Number(id), c.env.QR_SIGNING_SECRET!, expiryMinutes);

    // Generate QR code image
    const qrImage = await generateQRCodePNG(qrData, 300);

    return successResponse(c, {
      kegiatan_id: kegiatan.id,
      nama_kegiatan: kegiatan.nama_kegiatan,
      tanggal: kegiatan.tanggal,
      qr_data: qrData,
      qr_image: qrImage,
      expires_in_minutes: expiryMinutes,
      expires_at: new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString()
    });
  } catch (e: any) {
    console.error('Generate QR error:', e);
    return Errors.internal(c);
  }
});

// Check-in via QR code scan
absensi.post('/checkin/qr', async (c) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const { qr_data, keterangan } = await c.req.json();

    if (!qr_data) {
      return Errors.validation(c, 'QR data tidak boleh kosong');
    }

    // Verify QR code
    const { verifySecureToken } = await import('../lib/qrcode');
    const verification = await verifySecureToken(qr_data, c.env.QR_SIGNING_SECRET);

    if (!verification.valid) {
      return Errors.validation(c, verification.error || 'QR code tidak valid');
    }

    const kegiatanId = verification.kegiatanId!;

    // Check if kegiatan exists
    const kegiatan: any = await c.env.DB.prepare(
      'SELECT id, nama_kegiatan, is_locked FROM kegiatan WHERE id = ?'
    ).bind(kegiatanId).first();

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }
    if (kegiatan.is_locked === 1) return Errors.validation(c, 'Presensi kegiatan ini telah dikunci');

    // Check if already checked in
    const existing: any = await c.env.DB.prepare(
      'SELECT id FROM absensi WHERE kegiatan_id = ? AND user_id = ?'
    ).bind(kegiatanId, user.id).first();

    if (existing) {
      return Errors.validation(c, 'Anda sudah check-in untuk kegiatan ini');
    }

    // Perform check-in
    const result = await c.env.DB.prepare(`
      INSERT INTO absensi (kegiatan_id, user_id, keterangan)
      SELECT ?, ?, ? WHERE EXISTS (
        SELECT 1 FROM kegiatan WHERE id = ? AND COALESCE(is_locked, 0) = 0
      )
    `).bind(kegiatanId, user.id, keterangan?.trim() || 'Check-in via QR', kegiatanId).run();

    if (result.meta.changes === 0) return Errors.validation(c, 'Presensi kegiatan ini telah dikunci');

    return successResponse(c, {
      id: result.meta.last_row_id,
      kegiatan_id: kegiatanId,
      nama_kegiatan: kegiatan.nama_kegiatan,
      waktu_checkin: new Date().toISOString(),
      method: 'qr'
    }, 'Check-in berhasil');
  } catch (e: any) {
    console.error('QR Checkin error:', e);
    return Errors.internal(c);
  }
});

// Verify QR code (for preview before check-in — requires session & rate limit)
absensi.post('/verify-qr', requireSession, rateLimitMiddleware(RATE_LIMITS.api), async (c) => {
  try {
    const { qr_data } = await c.req.json();

    if (!qr_data) {
      return Errors.validation(c, 'QR data tidak boleh kosong');
    }

    // Verify QR code
    const { verifySecureToken } = await import('../lib/qrcode');
    const verification = await verifySecureToken(qr_data, c.env.QR_SIGNING_SECRET);

    if (!verification.valid) {
      return successResponse(c, {
        valid: false,
        error: verification.error,
        expired: verification.expired || false
      });
    }

    // Get kegiatan info
    const kegiatan: any = await c.env.DB.prepare(
      'SELECT id, nama_kegiatan, tanggal, waktu_mulai, tempat FROM kegiatan WHERE id = ?'
    ).bind(verification.kegiatanId).first();

    if (!kegiatan) {
      return successResponse(c, {
        valid: false,
        error: 'Kegiatan tidak ditemukan'
      });
    }

    return successResponse(c, {
      valid: true,
      kegiatan: {
        id: kegiatan.id,
        nama_kegiatan: kegiatan.nama_kegiatan,
        tanggal: kegiatan.tanggal,
        waktu_mulai: kegiatan.waktu_mulai,
        tempat: kegiatan.tempat
      }
    });
  } catch (e: any) {
    console.error('Verify QR error:', e);
    return Errors.internal(c);
  }
});

export default absensi;
