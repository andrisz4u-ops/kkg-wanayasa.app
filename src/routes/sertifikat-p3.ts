import type { Hono } from 'hono';
import { successResponse, Errors } from '../lib/response';
import { requireSession } from '../lib/session-middleware';
import { hasPermission, PERMISSIONS } from '../lib/permissions';
import {
  allocateCertificateNumbers,
  buildCertificateSnapshot,
  buildFallbackMateriList,
  hasCompleteReflections,
  isValidCertificateDate,
  READY_CERTIFICATE_SQL,
  resolveCertificateOrgCode,
} from '../lib/certificate-issuance';
import {
  resolveCertSigningSecret,
  signCertificatePayload,
  verifySignerPin,
} from '../lib/certificate-crypto';
import { getOrganizationSettings } from '../lib/organization';
import { createAuditLog } from '../lib/audit';
import type { AppBindings } from '../types/env';

const VALID_RECIPIENT_ROLES = new Set([
  'PESERTA AKTIF',
  'NARASUMBER',
  'FASILITATOR',
  'MODERATOR',
  'PANITIA',
  'PEMATERI',
]);
const VALID_THEMES = new Set(['classic_navy', 'merdeka_teal', 'modern_charcoal']);

function getRole(user: any): string {
  return String(user?.role_extended || user?.role_label || user?.role || '').toLowerCase();
}

function canViewAllCerts(user: any): boolean {
  const role = getRole(user);
  return role === 'admin' || role === 'super_admin' || hasPermission(role, PERMISSIONS.SERTIFIKAT_VIEW_ALL);
}

function canIssueManualCerts(user: any): boolean {
  const role = getRole(user);
  return ['super_admin', 'admin', 'pengawas'].includes(role);
}

function canCreateSeriesProgram(user: any): boolean {
  const role = getRole(user);
  return ['super_admin', 'admin', 'ketua_kkg', 'operator'].includes(role);
}

function canIssueSeriesCerts(user: any): boolean {
  const role = getRole(user);
  // Separation of Duties: issuing dual-signed series certificates requires Pengawas or strict Admin authority
  return ['super_admin', 'admin', 'pengawas'].includes(role);
}

function parsePositiveId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function generateTokenHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function isMissingTableErr(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  return /no such table|no such column/i.test(msg);
}

async function loadSignerProfilesMap(db: D1Database): Promise<{ ketua?: any; pengawas?: any }> {
  try {
    const rows = await db.prepare(
      `SELECT role_type, user_id, nama_gelar, nip, jabatan, instansi, signature_r2_key, stamp_r2_key, pin_hash FROM signer_profiles`
    ).all();
    const out: { ketua?: any; pengawas?: any } = {};
    for (const r of (rows.results || []) as any[]) {
      if (r.role_type === 'ketua_kkg') out.ketua = r;
      else if (r.role_type === 'pengawas') out.pengawas = r;
    }
    return out;
  } catch {
    return {};
  }
}

async function enforceDualSignerPins(
  c: any,
  user: any,
  body: any,
  signers: { ketua?: any; pengawas?: any },
  contextLabel: string
): Promise<Response | null> {
  const callerRole = getRole(user);
  const pengawasPinHash = String(signers.pengawas?.pin_hash || '').trim();

  // Fail-closed SoD for Pengawas signature: non-pengawas callers can NEVER bypass when PIN is unset
  if (callerRole !== 'pengawas') {
    if (!pengawasPinHash) {
      return Errors.forbidden(
        c,
        'PIN Pengawas belum disetel; penerbitan sertifikat ber-TTD Pengawas wajib disetujui Pengawas atau disertai PIN Pengawas aktif'
      );
    }
    const providedPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const pinOk = providedPin ? await verifySignerPin(providedPin, pengawasPinHash) : false;
    if (!pinOk) {
      return Errors.forbidden(
        c,
        `PIN pengesahan 6 digit Pengawas Pembina wajib diisi dan sesuai sebelum menerbitkan ${contextLabel}.`
      );
    }
  } else if (pengawasPinHash) {
    const providedPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
    const pinOk = providedPin ? await verifySignerPin(providedPin, pengawasPinHash) : false;
    if (!pinOk) {
      return Errors.forbidden(
        c,
        `PIN pengesahan 6 digit Pengawas Pembina wajib diisi dan sesuai sebelum menerbitkan ${contextLabel}.`
      );
    }
  }

  // Ketua KKG PIN Guard: when Ketua KKG has an active PIN and caller is not ketua_kkg, require valid ketua_pin
  const ketuaPinHash = String(signers.ketua?.pin_hash || '').trim();
  if (ketuaPinHash && callerRole !== 'ketua_kkg') {
    const providedKetuaPin = typeof body?.ketua_pin === 'string' ? body.ketua_pin.trim() : '';
    const ketuaPinOk = providedKetuaPin ? await verifySignerPin(providedKetuaPin, ketuaPinHash) : false;
    if (!ketuaPinOk) {
      return Errors.forbidden(
        c,
        `PIN pengesahan 6 digit Ketua KKG wajib diisi dan sesuai sebelum menerbitkan ${contextLabel}.`
      );
    }
  }

  return null;
}

function normalizeMateriInput(raw: unknown, alokasiJp: number, judul: string): Array<{ materi: string; narasumber?: string; jp: number }> {
  let list: any[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {}
  }
  const cleaned = list
    .filter((item) => item && typeof item.materi === 'string' && item.materi.trim())
    .map((item) => ({
      materi: String(item.materi).trim().slice(0, 250),
      ...(typeof item.narasumber === 'string' && item.narasumber.trim()
        ? { narasumber: item.narasumber.trim().slice(0, 150) }
        : {}),
      jp: Math.max(1, Math.round(Number(item.jp) || 1)),
    }));
  return cleaned.length > 0 ? cleaned : buildFallbackMateriList(alokasiJp, judul);
}

export function registerSertifikatP3Routes(sertifikat: Hono<{ Bindings: AppBindings; Variables: { user: any } }>) {
  // -------------------------------------------------------------
  // 1. Portofolio Guru Lengkap: Terbit + Menunggu Penerbitan + Total JP
  // -------------------------------------------------------------
  sertifikat.get('/saya/summary', requireSession, async (c) => {
    try {
      const user = c.get('user');

      const presensiRes = await c.env.DB.prepare(`
        SELECT s.id, s.nomor_sertifikat, s.token_hash, s.status,
               s.created_at as diterbitkan_at, s.issued_at, s.recipient_role,
               k.id as kegiatan_id, k.nama_kegiatan, k.jenis_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber,
               k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
               k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at
        FROM sertifikat_presensi s
        JOIN kegiatan k ON s.kegiatan_id = k.id
        JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.user_id = ? AND ${READY_CERTIFICATE_SQL}
        ORDER BY k.tanggal DESC
      `).bind(user.id).all().catch(async (err) => {
        if (!isMissingTableErr(err)) throw err;
        return c.env.DB.prepare(`
          SELECT s.id, s.nomor_sertifikat, s.token_hash, s.status,
                 s.created_at as diterbitkan_at,
                 k.id as kegiatan_id, k.nama_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber,
                 k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
                 k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at
          FROM sertifikat_presensi s
          JOIN kegiatan k ON s.kegiatan_id = k.id
          JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
          WHERE s.user_id = ? AND ${READY_CERTIFICATE_SQL}
          ORDER BY k.tanggal DESC
        `).bind(user.id).all();
      });

      const presensiIssued = (presensiRes.results || []).map((r: any) => ({
        ...r,
        source: 'presensi',
        recipient_role: r.recipient_role || 'PESERTA AKTIF',
        alokasi_jp: Math.max(1, Math.round(Number(r.alokasi_jp) || 4)),
      }));

      let manualIssued: any[] = [];
      try {
        const manualRes = await c.env.DB.prepare(`
          SELECT id, source_type, kegiatan_id, program_id, nomor_sertifikat, token_hash, status,
                 issued_at as diterbitkan_at, recipient_role,
                 judul_kegiatan as nama_kegiatan, jenis_kegiatan,
                 tanggal_mulai as tanggal, tanggal_selesai, tempat, alokasi_jp, narasumber,
                 ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
                 ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
          FROM sertifikat_manual
          WHERE user_id = ? AND status = 'terbit'
          ORDER BY tanggal_mulai DESC, id DESC
        `).bind(user.id).all();
        manualIssued = (manualRes.results || []).map((r: any) => ({
          ...r,
          source: r.source_type || 'manual',
          recipient_role: r.recipient_role || 'PESERTA AKTIF',
          alokasi_jp: Math.max(1, Math.round(Number(r.alokasi_jp) || 4)),
        }));
      } catch (err) {
        if (!isMissingTableErr(err)) throw err;
      }

      const issued = [...presensiIssued, ...manualIssued].sort((a, b) =>
        String(b.tanggal || '').localeCompare(String(a.tanggal || ''))
      );

      // Pending activities where the teacher attended ('hadir') but does not yet have a ready certificate
      const pendingRaw = await c.env.DB.prepare(`
        SELECT k.id as kegiatan_id, k.nama_kegiatan, k.tanggal, k.tempat, k.alokasi_jp,
               k.ttd_ketua_at, k.ttd_pengawas_at, k.approval_status,
               a.status as attendance_status, a.waktu_checkin,
               s.id as sertifikat_id, s.nomor_sertifikat, s.status as cert_status,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi
        FROM absensi a
        JOIN kegiatan k ON k.id = a.kegiatan_id
        LEFT JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
        WHERE a.user_id = ? AND a.status = 'hadir'
        ORDER BY k.tanggal DESC
        LIMIT 50
      `).bind(user.id).all().catch(async (err) => {
        if (!isMissingTableErr(err)) throw err;
        return c.env.DB.prepare(`
          SELECT k.id as kegiatan_id, k.nama_kegiatan, k.tanggal, k.tempat, k.alokasi_jp,
                 k.ttd_ketua_at, k.ttd_pengawas_at,
                 a.status as attendance_status, a.waktu_checkin,
                 s.id as sertifikat_id, s.nomor_sertifikat, s.status as cert_status,
                 s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi
          FROM absensi a
          JOIN kegiatan k ON k.id = a.kegiatan_id
          LEFT JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
          WHERE a.user_id = ? AND a.status = 'hadir'
          ORDER BY k.tanggal DESC
          LIMIT 50
        `).bind(user.id).all();
      });

      const pending = (pendingRaw.results || [])
        .filter((r: any) => {
          if (r.cert_status === 'revoked') return false;
          const isReady = Boolean(
            r.cert_status === 'terbit' &&
            r.nomor_sertifikat &&
            !String(r.nomor_sertifikat).startsWith('DRAFT-') &&
            hasCompleteReflections(r) &&
            r.ttd_ketua_at &&
            r.ttd_pengawas_at
          );
          return !isReady;
        })
        .map((r: any) => {
          const hasReflection = hasCompleteReflections(r);
          const hasKetua = Boolean(r.ttd_ketua_at);
          const hasPengawas = Boolean(r.ttd_pengawas_at);
          const nextStep = !hasReflection
            ? 'isi_refleksi'
            : !hasKetua
              ? 'menunggu_ketua'
              : !hasPengawas
                ? 'menunggu_pengawas'
                : 'siap_sinkronisasi';
          return {
            kegiatan_id: Number(r.kegiatan_id),
            nama_kegiatan: r.nama_kegiatan,
            tanggal: r.tanggal,
            tempat: r.tempat || '',
            alokasi_jp: Math.max(1, Math.round(Number(r.alokasi_jp) || 4)),
            has_attended: true,
            has_reflection: hasReflection,
            has_ketua_sign: hasKetua,
            has_pengawas_sign: hasPengawas,
            approval_status: r.approval_status || 'draft',
            next_step: nextStep,
          };
        });

      const totalJp = issued.reduce((sum, item) => sum + (Number(item.alokasi_jp) || 0), 0);
      const years = Array.from(
        new Set(issued.map((item) => String(item.tanggal || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))
      ).sort((a, b) => b.localeCompare(a));

      return successResponse(c, {
        issued,
        pending,
        total_jp: totalJp,
        total_certificates: issued.length,
        pending_count: pending.length,
        years,
      });
    } catch (e: any) {
      console.error('Get certificate summary error:', e);
      return Errors.internal(c);
    }
  });

  // -------------------------------------------------------------
  // 2. Dashboard Rekap Admin/Pengawas per Kegiatan (Semua Peserta Hadir + Sertifikat)
  // -------------------------------------------------------------
  sertifikat.get('/admin/recap/:kegiatanId', requireSession, async (c) => {
    try {
      const user = c.get('user');
      if (!canViewAllCerts(user)) {
        return Errors.forbidden(c, 'Hanya pengurus atau pengawas yang dapat mengakses rekap sertifikat');
      }
      const kegiatanId = parsePositiveId(c.req.param('kegiatanId'));
      if (!kegiatanId) {
        return Errors.validation(c, 'ID kegiatan tidak valid');
      }

      const kegiatan: any = await c.env.DB.prepare(
        `SELECT id, nama_kegiatan, tanggal, tempat, alokasi_jp, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?`
      ).bind(kegiatanId).first();
      if (!kegiatan) {
        return Errors.notFound(c, 'Kegiatan');
      }

      const rowsRes = await c.env.DB.prepare(`
        SELECT a.user_id, a.status as attendance_status, a.waktu_checkin,
               u.nama as nama_guru, u.nip, u.sekolah,
               s.id as sertifikat_id, s.nomor_sertifikat, s.token_hash, s.status as cert_status,
               s.issued_at, s.revoked_at, s.revoked_reason, s.recipient_role,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi
        FROM absensi a
        JOIN users u ON u.id = a.user_id
        LEFT JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
        WHERE a.kegiatan_id = ? AND a.status = 'hadir'
        ORDER BY u.nama ASC
      `).bind(kegiatanId).all();

      const items = (rowsRes.results || []).map((r: any) => {
        const hasReflection = hasCompleteReflections(r);
        let derivedStatus = 'belum_refleksi';
        if (r.cert_status === 'revoked') derivedStatus = 'revoked';
        else if (r.cert_status === 'terbit' && r.nomor_sertifikat && !String(r.nomor_sertifikat).startsWith('DRAFT-')) {
          derivedStatus = 'terbit';
        } else if (hasReflection) {
          derivedStatus = 'menunggu_pengesahan';
        }
        return {
          source: 'presensi',
          sertifikat_id: r.sertifikat_id || null,
          user_id: Number(r.user_id),
          nama_guru: r.nama_guru,
          nip: r.nip || '-',
          sekolah: r.sekolah || '-',
          recipient_role: r.recipient_role || 'PESERTA AKTIF',
          nomor_sertifikat: derivedStatus === 'terbit' || derivedStatus === 'revoked' ? r.nomor_sertifikat : '-',
          token_hash: r.token_hash || null,
          status: derivedStatus,
          has_reflection: hasReflection,
          issued_at: r.issued_at || null,
          revoked_reason: r.revoked_reason || null,
        };
      });

      const stats = {
        total_hadir: items.length,
        terbit: items.filter((i) => i.status === 'terbit').length,
        menunggu_pengesahan: items.filter((i) => i.status === 'menunggu_pengesahan').length,
        belum_refleksi: items.filter((i) => i.status === 'belum_refleksi').length,
        revoked: items.filter((i) => i.status === 'revoked').length,
      };

      return successResponse(c, { kegiatan, stats, items });
    } catch (e: any) {
      console.error('Get admin certificate recap error:', e);
      return Errors.internal(c);
    }
  });

  // -------------------------------------------------------------
  // 3. Daftar Sertifikat Manual / Bulk / Seri (Admin/Pengawas)
  // -------------------------------------------------------------
  sertifikat.get('/admin/manual', requireSession, async (c) => {
    try {
      const user = c.get('user');
      if (!canViewAllCerts(user)) {
        return Errors.forbidden(c, 'Anda tidak memiliki akses melihat daftar sertifikat manual');
      }
      const source = (c.req.query('source') || '').trim();
      const q = (c.req.query('q') || '').trim();

      const where: string[] = [];
      const params: any[] = [];
      if (source && ['manual', 'bulk', 'series'].includes(source)) {
        where.push('source_type = ?');
        params.push(source);
      }
      if (q) {
        where.push('(recipient_name LIKE ? OR nomor_sertifikat LIKE ? OR judul_kegiatan LIKE ?)');
        const like = `%${q}%`;
        params.push(like, like, like);
      }

      const sql = `
        SELECT id, source_type, kegiatan_id, program_id, user_id,
               nomor_sertifikat, token_hash, recipient_name, recipient_nip, recipient_school,
               recipient_role, judul_kegiatan, jenis_kegiatan, tanggal_mulai, tanggal_selesai,
               alokasi_jp, status, issued_at, revoked_at, revoked_reason
        FROM sertifikat_manual
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY id DESC
        LIMIT 200
      `;
      const res = await c.env.DB.prepare(sql).bind(...params).all();
      return successResponse(c, res.results || []);
    } catch (e: any) {
      if (isMissingTableErr(e)) return successResponse(c, []);
      console.error('List manual certificates error:', e);
      return Errors.internal(c);
    }
  });

  // -------------------------------------------------------------
  // 4. Penerbitan Manual & Bulk (Narasumber, Fasilitator, Panitia, Tamu Eksternal)
  // -------------------------------------------------------------
  async function handleManualOrBulkIssue(c: any, sourceType: 'manual' | 'bulk') {
    const user = c.get('user');
    if (!canIssueManualCerts(user)) {
      return Errors.forbidden(c, 'Hanya Admin atau Pengawas Pembina yang dapat menerbitkan sertifikat manual/bulk bertanda tangan ganda');
    }

    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const judulKegiatan = typeof body?.judul_kegiatan === 'string' ? body.judul_kegiatan.trim() : '';
    const tanggalMulai = typeof body?.tanggal_mulai === 'string' ? body.tanggal_mulai.trim() : '';
    const tanggalSelesai = typeof body?.tanggal_selesai === 'string' && body.tanggal_selesai.trim()
      ? body.tanggal_selesai.trim()
      : null;

    if (!judulKegiatan || judulKegiatan.length < 3 || judulKegiatan.length > 250) {
      return Errors.validation(c, 'Judul kegiatan wajib diisi (3–250 karakter)');
    }
    if (!isValidCertificateDate(tanggalMulai)) {
      return Errors.validation(c, 'Format tanggal mulai tidak valid (gunakan YYYY-MM-DD)');
    }
    if (tanggalSelesai && !isValidCertificateDate(tanggalSelesai)) {
      return Errors.validation(c, 'Format tanggal selesai tidak valid (gunakan YYYY-MM-DD)');
    }

    const alokasiJp = Math.round(Number(body?.alokasi_jp));
    if (!Number.isInteger(alokasiJp) || alokasiJp < 1 || alokasiJp > 120) {
      return Errors.validation(c, 'Alokasi JP harus berupa bilangan bulat antara 1 hingga 120');
    }

    const jenisKegiatan = (typeof body?.jenis_kegiatan === 'string' && body.jenis_kegiatan.trim())
      ? body.jenis_kegiatan.trim().slice(0, 150)
      : 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)';
    const tempat = typeof body?.tempat === 'string' ? body.tempat.trim().slice(0, 150) : '';
    const narasumber = typeof body?.narasumber === 'string' ? body.narasumber.trim().slice(0, 200) : '';
    const certTheme = VALID_THEMES.has(body?.cert_theme) ? body.cert_theme : 'classic_navy';
    const prefix = (typeof body?.nomor_surat_prefix === 'string' && body.nomor_surat_prefix.trim())
      ? body.nomor_surat_prefix.trim().slice(0, 30)
      : '421.2';
    const kegiatanId = body?.kegiatan_id ? parsePositiveId(body.kegiatan_id) : null;

    const rawRecipients = sourceType === 'bulk'
      ? (Array.isArray(body?.recipients) ? body.recipients : [])
      : [body];

    if (rawRecipients.length === 0 || rawRecipients.length > 100) {
      return Errors.validation(c, 'Jumlah penerima harus antara 1 hingga 100 orang per penerbitan');
    }

    const recipients: Array<{
      user_id: number | null;
      recipient_name: string;
      recipient_nip: string;
      recipient_school: string;
      recipient_mapel: string;
      recipient_role: string;
    }> = [];

    for (let idx = 0; idx < rawRecipients.length; idx++) {
      const r = rawRecipients[idx];
      const name = typeof r?.recipient_name === 'string' ? r.recipient_name.trim() : '';
      if (!name || name.length < 2) {
        return Errors.validation(c, `Nama penerima baris #${idx + 1} wajib diisi`);
      }
      const roleRaw = typeof r?.recipient_role === 'string' ? r.recipient_role.trim().toUpperCase() : 'NARASUMBER';
      const role = VALID_RECIPIENT_ROLES.has(roleRaw) ? roleRaw : 'PESERTA AKTIF';
      recipients.push({
        user_id: r?.user_id ? parsePositiveId(r.user_id) : null,
        recipient_name: name.slice(0, 150),
        recipient_nip: typeof r?.recipient_nip === 'string' ? r.recipient_nip.trim().slice(0, 50) : '',
        recipient_school: typeof r?.recipient_school === 'string' ? r.recipient_school.trim().slice(0, 150) : '',
        recipient_mapel: typeof r?.recipient_mapel === 'string' ? r.recipient_mapel.trim().slice(0, 100) : '',
        recipient_role: role,
      });
    }

    const [orgCode, orgProfile, signers] = await Promise.all([
      resolveCertificateOrgCode(c.env.DB),
      getOrganizationSettings(c.env.DB),
      loadSignerProfilesMap(c.env.DB),
    ]);

    // Separation of Duties & Fail-Closed PIN Guard on instant Manual/Bulk issuance
    const pinGuardErr = await enforceDualSignerPins(c, user, body, signers, 'sertifikat resmi');
    if (pinGuardErr) return pinGuardErr;

    // Auto-resolve user_id for internal KKG teachers matched by NIP so Narasumber/Panitia certificates appear in "Sertifikat Saya"
    const unresolvedNips = Array.from(
      new Set(
        recipients
          .filter((r) => !r.user_id && r.recipient_nip)
          .map((r) => r.recipient_nip.replace(/\s+/g, ''))
          .filter((n) => n.length >= 8)
      )
    );
    if (unresolvedNips.length > 0) {
      try {
        const placeholders = unresolvedNips.map(() => '?').join(', ');
        const matchedUsers = await c.env.DB.prepare(
          `SELECT id, REPLACE(TRIM(nip), ' ', '') AS clean_nip FROM users WHERE REPLACE(TRIM(nip), ' ', '') IN (${placeholders})`
        ).bind(...unresolvedNips).all();
        const nipToUserId = new Map<string, number>();
        for (const u of (matchedUsers.results || []) as any[]) {
          if (u.clean_nip && u.id) nipToUserId.set(String(u.clean_nip), Number(u.id));
        }
        for (const r of recipients) {
          if (!r.user_id && r.recipient_nip) {
            const matchedId = nipToUserId.get(r.recipient_nip.replace(/\s+/g, ''));
            if (matchedId) r.user_id = matchedId;
          }
        }
      } catch (_) {}
    }

    const dateObj = new Date(tanggalMulai);
    const numbers = await allocateCertificateNumbers(c.env.DB, orgCode, dateObj, prefix, recipients.length);
    const materiList = normalizeMateriInput(body?.materi_struktur, alokasiJp, judulKegiatan);
    const materiJson = JSON.stringify(materiList);
    const issuedAt = new Date().toISOString();
    const secret = resolveCertSigningSecret(c.env);

    const ketuaNama = signers.ketua?.nama_gelar || orgProfile.nama_ketua || 'Ketua KKG';
    const ketuaNip = signers.ketua?.nip || orgProfile.nip_ketua || '';
    const pengawasNama = signers.pengawas?.nama_gelar || orgProfile.pengawas_nama || 'Pengawas Pembina SD';
    const pengawasNip = signers.pengawas?.nip || orgProfile.pengawas_nip || '';

    const activityPseudo = {
      id: kegiatanId || 0,
      nama_kegiatan: judulKegiatan,
      jenis_kegiatan: jenisKegiatan,
      tanggal: tanggalMulai,
      tempat: tempat || orgProfile.alamat_sekretariat || 'Sekretariat KKG',
      alokasi_jp: alokasiJp,
      narasumber: narasumber || `Tim Fasilitator ${orgProfile.nama_kkg || 'KKG'}`,
      cert_theme: certTheme,
      ttd_ketua_nama: ketuaNama,
      ttd_ketua_nip: ketuaNip,
      ttd_ketua_at: issuedAt,
      ttd_pengawas_nama: pengawasNama,
      ttd_pengawas_nip: pengawasNip,
      ttd_pengawas_at: issuedAt,
    };

    const prepared = await Promise.all(
      recipients.map(async (r, i) => {
        const nomor = numbers[i];
        const tokenHash = generateTokenHex();
        const snapshot = buildCertificateSnapshot({
          nomorSertifikat: nomor,
          issuedAt,
          candidate: {
            user_id: r.user_id || 0,
            nama: r.recipient_name,
            nip: r.recipient_nip,
            sekolah: r.recipient_school,
            mata_pelajaran: r.recipient_mapel,
            recipient_role: r.recipient_role,
          },
          activity: activityPseudo,
          materiList,
          signers,
          orgProfile,
          orgCode,
        });
        const signed = await signCertificatePayload(snapshot, secret);
        return { ...r, nomor, tokenHash, ...signed };
      })
    );

    const insertSql = `
      INSERT INTO sertifikat_manual (
        source_type, kegiatan_id, user_id, nomor_sertifikat, token_hash,
        recipient_name, recipient_nip, recipient_school, recipient_mapel, recipient_role,
        judul_kegiatan, jenis_kegiatan, tanggal_mulai, tanggal_selesai, tempat,
        alokasi_jp, narasumber, materi_struktur, cert_theme,
        ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
        ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at,
        status, issued_at, issued_by, snapshot_json, payload_sha256, digital_sig
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'terbit', ?, ?, ?, ?, ?)
    `;

    const createdItems: Array<{ nomor_sertifikat: string; token_hash: string; recipient_name: string; recipient_role: string }> = [];
    for (let i = 0; i < prepared.length; i += 25) {
      const chunk = prepared.slice(i, i + 25);
      const stmts = chunk.map((p) =>
        c.env.DB.prepare(insertSql).bind(
          sourceType,
          kegiatanId,
          p.user_id,
          p.nomor,
          p.tokenHash,
          p.recipient_name,
          p.recipient_nip,
          p.recipient_school,
          p.recipient_mapel,
          p.recipient_role,
          judulKegiatan,
          jenisKegiatan,
          tanggalMulai,
          tanggalSelesai,
          activityPseudo.tempat,
          alokasiJp,
          activityPseudo.narasumber,
          materiJson,
          certTheme,
          ketuaNama,
          ketuaNip,
          issuedAt,
          pengawasNama,
          pengawasNip,
          issuedAt,
          issuedAt,
          user.id,
          p.snapshotJson,
          p.payloadSha256,
          p.digitalSig
        )
      );
      await c.env.DB.batch(stmts);
      for (const p of chunk) {
        createdItems.push({
          nomor_sertifikat: p.nomor,
          token_hash: p.tokenHash,
          recipient_name: p.recipient_name,
          recipient_role: p.recipient_role,
        });
      }
    }

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_MANUAL_ISSUE',
      entity_type: 'sertifikat_manual',
      details: {
        source_type: sourceType,
        judul_kegiatan: judulKegiatan,
        count: createdItems.length,
        alokasi_jp: alokasiJp,
      },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(
      c,
      { count: createdItems.length, certificates: createdItems },
      `${createdItems.length} sertifikat berhasil diterbitkan secara resmi!`,
      201
    );
  }

  sertifikat.post('/manual', requireSession, async (c) => {
    try {
      return await handleManualOrBulkIssue(c, 'manual');
    } catch (e: any) {
      console.error('Manual issue certificate error:', e);
      return Errors.internal(c);
    }
  });

  sertifikat.post('/bulk', requireSession, async (c) => {
    try {
      return await handleManualOrBulkIssue(c, 'bulk');
    } catch (e: any) {
      console.error('Bulk issue certificate error:', e);
      return Errors.internal(c);
    }
  });

  // -------------------------------------------------------------
  // 5. Program Seri Multi-Pertemuan (mis. 1 Semester = 32 JP, minimal hadir 75%)
  // -------------------------------------------------------------
  sertifikat.get('/programs', requireSession, async (c) => {
    try {
      const user = c.get('user');
      if (!canViewAllCerts(user)) {
        return Errors.forbidden(c, 'Hanya pengurus atau pengawas yang dapat mengakses program sertifikat seri');
      }
      const programsRes = await c.env.DB.prepare(`
        SELECT p.*,
               (SELECT COUNT(*) FROM program_kegiatan_map m WHERE m.program_id = p.id) AS total_sessions,
               (SELECT COALESCE(SUM(k.alokasi_jp), 0) FROM program_kegiatan_map m JOIN kegiatan k ON k.id = m.kegiatan_id WHERE m.program_id = p.id) AS total_jp,
               (SELECT COUNT(*) FROM sertifikat_manual sm WHERE sm.program_id = p.id AND sm.status = 'terbit') AS issued_count
        FROM program_sertifikat p
        ORDER BY p.id DESC
        LIMIT 100
      `).all();
      return successResponse(c, programsRes.results || []);
    } catch (e: any) {
      if (isMissingTableErr(e)) return successResponse(c, []);
      console.error('List certificate programs error:', e);
      return Errors.internal(c);
    }
  });

  sertifikat.post('/programs', requireSession, async (c) => {
    try {
      const user = c.get('user');
      if (!canCreateSeriesProgram(user)) {
        return Errors.forbidden(c, 'Hanya Admin, Operator, atau Ketua KKG yang dapat membuat program seri');
      }

      let body: any;
      try {
        body = await c.req.json();
      } catch {
        return Errors.validation(c, 'Format JSON tidak valid');
      }

      const namaProgram = typeof body?.nama_program === 'string' ? body.nama_program.trim() : '';
      if (!namaProgram || namaProgram.length < 3 || namaProgram.length > 250) {
        return Errors.validation(c, 'Nama program seri wajib diisi (3–250 karakter)');
      }

      const rawIds: number[] = Array.isArray(body?.kegiatan_ids)
        ? Array.from(new Set(body.kegiatan_ids.map((x: any) => Number(x)).filter((n: number) => Number.isInteger(n) && n > 0)))
        : [];
      if (rawIds.length < 2) {
        return Errors.validation(c, 'Program seri minimal menggabungkan 2 kegiatan KKG');
      }

      const minPct = body?.min_attendance_pct !== undefined ? Math.round(Number(body.min_attendance_pct)) : 75;
      if (!Number.isInteger(minPct) || minPct < 1 || minPct > 100) {
        return Errors.validation(c, 'Minimal persentase kehadiran harus antara 1 hingga 100');
      }

      const placeholders = rawIds.map(() => '?').join(',');
      const sessionsRes = await c.env.DB.prepare(
        `SELECT id, tanggal, alokasi_jp FROM kegiatan WHERE id IN (${placeholders}) ORDER BY tanggal ASC, id ASC`
      ).bind(...rawIds).all();
      const sessions = (sessionsRes.results || []) as any[];
      if (sessions.length < 2) {
        return Errors.validation(c, 'Minimal 2 kegiatan valid harus ditemukan');
      }

      const tanggalMulai = body?.tanggal_mulai && isValidCertificateDate(body.tanggal_mulai)
        ? body.tanggal_mulai
        : sessions[0].tanggal;
      const tanggalSelesai = body?.tanggal_selesai && isValidCertificateDate(body.tanggal_selesai)
        ? body.tanggal_selesai
        : sessions[sessions.length - 1].tanggal;
      const jenisKegiatan = typeof body?.jenis_kegiatan === 'string' && body.jenis_kegiatan.trim()
        ? body.jenis_kegiatan.trim().slice(0, 150)
        : 'Program Pengembangan Keprofesian Berkelanjutan (PKB)';
      const tahunAjaran = typeof body?.tahun_ajaran === 'string' ? body.tahun_ajaran.trim().slice(0, 30) : '';
      const tempat = typeof body?.tempat === 'string' ? body.tempat.trim().slice(0, 150) : '';
      const narasumber = typeof body?.narasumber === 'string' ? body.narasumber.trim().slice(0, 200) : '';
      const certTheme = VALID_THEMES.has(body?.cert_theme) ? body.cert_theme : 'classic_navy';
      const prefix = typeof body?.nomor_surat_prefix === 'string' && body.nomor_surat_prefix.trim()
        ? body.nomor_surat_prefix.trim().slice(0, 30)
        : '421.2';

      const insertProg = await c.env.DB.prepare(`
        INSERT INTO program_sertifikat (
          nama_program, jenis_kegiatan, tahun_ajaran, tanggal_mulai, tanggal_selesai,
          tempat, min_attendance_pct, cert_theme, nomor_surat_prefix, narasumber, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        namaProgram, jenisKegiatan, tahunAjaran, tanggalMulai, tanggalSelesai,
        tempat, minPct, certTheme, prefix, narasumber, user.id
      ).run();

      const programId = Number(insertProg.meta.last_row_id);
      const mapStmts = sessions.map((s, idx) =>
        c.env.DB.prepare(
          `INSERT OR IGNORE INTO program_kegiatan_map (program_id, kegiatan_id, urutan) VALUES (?, ?, ?)`
        ).bind(programId, Number(s.id), idx + 1)
      );
      await c.env.DB.batch(mapStmts);

      await createAuditLog(c.env.DB, {
        user_id: user.id,
        action: 'SERTIFIKAT_PROGRAM_CREATE',
        entity_type: 'program_sertifikat',
        entity_id: programId,
        details: { nama_program: namaProgram, sessions: sessions.length, min_attendance_pct: minPct },
      });

      return successResponse(c, {
        id: programId,
        nama_program: namaProgram,
        total_sessions: sessions.length,
        total_jp: sessions.reduce((s, k) => s + (Number(k.alokasi_jp) || 4), 0),
      }, 'Program sertifikat seri berhasil dibuat', 201);
    } catch (e: any) {
      console.error('Create certificate program error:', e);
      return Errors.internal(c);
    }
  });

  async function computeProgramEligibility(db: D1Database, programId: number) {
    const program: any = await db.prepare(`SELECT * FROM program_sertifikat WHERE id = ?`).bind(programId).first();
    if (!program) return null;

    const sessionsRes = await db.prepare(`
      SELECT k.id, k.nama_kegiatan, k.tanggal, k.alokasi_jp, k.narasumber, m.urutan
      FROM program_kegiatan_map m
      JOIN kegiatan k ON k.id = m.kegiatan_id
      WHERE m.program_id = ?
      ORDER BY m.urutan ASC, k.tanggal ASC
    `).bind(programId).all();
    const sessions = (sessionsRes.results || []) as any[];
    const totalSessions = sessions.length;
    if (totalSessions === 0) {
      return { program, sessions: [], candidates: [] };
    }

    const sessionIds = sessions.map((s) => Number(s.id));
    const ph = sessionIds.map(() => '?').join(',');
    const [attendanceRes, alreadyIssuedRes] = await Promise.all([
      db.prepare(`
        SELECT a.user_id, a.kegiatan_id, u.nama, u.nip, u.sekolah, u.mata_pelajaran
        FROM absensi a
        JOIN users u ON u.id = a.user_id
        WHERE a.kegiatan_id IN (${ph}) AND a.status = 'hadir'
      `).bind(...sessionIds).all(),
      db.prepare(`
        SELECT user_id, nomor_sertifikat, token_hash
        FROM sertifikat_manual
        WHERE program_id = ? AND status = 'terbit' AND user_id IS NOT NULL
      `).bind(programId).all(),
    ]);

    const issuedMap = new Map<number, any>();
    for (const r of (alreadyIssuedRes.results || []) as any[]) {
      issuedMap.set(Number(r.user_id), r);
    }

    const sessionById = new Map<number, any>(sessions.map((s) => [Number(s.id), s]));
    const byUser = new Map<number, {
      user_id: number;
      nama: string;
      nip: string;
      sekolah: string;
      mata_pelajaran: string;
      attended_session_ids: Set<number>;
    }>();

    for (const row of (attendanceRes.results || []) as any[]) {
      const uid = Number(row.user_id);
      if (!byUser.has(uid)) {
        byUser.set(uid, {
          user_id: uid,
          nama: row.nama,
          nip: row.nip || '',
          sekolah: row.sekolah || '',
          mata_pelajaran: row.mata_pelajaran || '',
          attended_session_ids: new Set(),
        });
      }
      byUser.get(uid)!.attended_session_ids.add(Number(row.kegiatan_id));
    }

    const minPct = Number(program.min_attendance_pct || 75);
    const candidates = Array.from(byUser.values())
      .map((u) => {
        const attendedSessions = sessions.filter((s) => u.attended_session_ids.has(Number(s.id)));
        const sessionsAttended = attendedSessions.length;
        const attendancePct = Math.round((sessionsAttended / totalSessions) * 100);
        const earnedJp = attendedSessions.reduce((sum, s) => sum + Math.max(1, Math.round(Number(s.alokasi_jp) || 4)), 0);
        const existingCert = issuedMap.get(u.user_id) || null;
        return {
          user_id: u.user_id,
          nama: u.nama,
          nip: u.nip,
          sekolah: u.sekolah,
          mata_pelajaran: u.mata_pelajaran,
          sessions_attended: sessionsAttended,
          total_sessions: totalSessions,
          attendance_pct: attendancePct,
          earned_jp: earnedJp,
          eligible: attendancePct >= minPct,
          already_issued: Boolean(existingCert),
          nomor_sertifikat: existingCert?.nomor_sertifikat || null,
          token_hash: existingCert?.token_hash || null,
          attended_sessions: attendedSessions.map((s) => ({
            materi: s.nama_kegiatan,
            ...(s.narasumber ? { narasumber: s.narasumber } : {}),
            jp: Math.max(1, Math.round(Number(s.alokasi_jp) || 4)),
          })),
        };
      })
      .sort((a, b) => b.attendance_pct - a.attendance_pct || a.nama.localeCompare(b.nama));

    return { program, sessions, candidates };
  }

  sertifikat.get('/programs/:id/preview', requireSession, async (c) => {
    try {
      const user = c.get('user');
      if (!canViewAllCerts(user)) {
        return Errors.forbidden(c, 'Anda tidak memiliki akses melihat kelayakan program seri');
      }
      const programId = parsePositiveId(c.req.param('id'));
      if (!programId) return Errors.validation(c, 'ID program tidak valid');

      const data = await computeProgramEligibility(c.env.DB, programId);
      if (!data) return Errors.notFound(c, 'Program sertifikat');

      return successResponse(c, {
        program: data.program,
        sessions: data.sessions,
        total_program_jp: data.sessions.reduce((sum, s) => sum + Math.max(1, Math.round(Number(s.alokasi_jp) || 4)), 0),
        eligible_count: data.candidates.filter((x) => x.eligible).length,
        pending_issue_count: data.candidates.filter((x) => x.eligible && !x.already_issued).length,
        candidates: data.candidates.map(({ attended_sessions: _a, ...rest }) => rest),
      });
    } catch (e: any) {
      console.error('Preview certificate program error:', e);
      return Errors.internal(c);
    }
  });

  sertifikat.post('/programs/:id/issue', requireSession, async (c) => {
    try {
      const user = c.get('user');
      if (!canIssueSeriesCerts(user)) {
        return Errors.forbidden(c, 'Hanya Administrator atau Pengawas Pembina yang dapat menerbitkan sertifikat seri');
      }
      const programId = parsePositiveId(c.req.param('id'));
      if (!programId) return Errors.validation(c, 'ID program tidak valid');
      const body: any = await c.req.json().catch(() => ({}));

      const data = await computeProgramEligibility(c.env.DB, programId);
      if (!data) return Errors.notFound(c, 'Program sertifikat');

      const toIssue = data.candidates.filter((x) => x.eligible && !x.already_issued);
      if (toIssue.length === 0) {
        return successResponse(c, { program_id: programId, issued_count: 0 }, 'Tidak ada peserta baru yang memenuhi syarat untuk diterbitkan.');
      }

      const [orgCode, orgProfile, signers] = await Promise.all([
        resolveCertificateOrgCode(c.env.DB),
        getOrganizationSettings(c.env.DB),
        loadSignerProfilesMap(c.env.DB),
      ]);

      // Separation of Duties & Fail-Closed PIN Guard on Series issuance
      const pinGuardErr = await enforceDualSignerPins(c, user, body, signers, 'sertifikat program seri');
      if (pinGuardErr) return pinGuardErr;

      const prog = data.program;
      const dateStr = isValidCertificateDate(prog.tanggal_selesai) ? prog.tanggal_selesai : prog.tanggal_mulai;
      const numbers = await allocateCertificateNumbers(
        c.env.DB,
        orgCode,
        new Date(dateStr),
        prog.nomor_surat_prefix || '421.2',
        toIssue.length
      );
      const issuedAt = new Date().toISOString();
      const secret = resolveCertSigningSecret(c.env);

      const ketuaNama = signers.ketua?.nama_gelar || orgProfile.nama_ketua || 'Ketua KKG';
      const ketuaNip = signers.ketua?.nip || orgProfile.nip_ketua || '';
      const pengawasNama = signers.pengawas?.nama_gelar || orgProfile.pengawas_nama || 'Pengawas Pembina SD';
      const pengawasNip = signers.pengawas?.nip || orgProfile.pengawas_nip || '';

      const prepared = await Promise.all(
        toIssue.map(async (cand, idx) => {
          const nomor = numbers[idx];
          const tokenHash = generateTokenHex();
          const materiList = cand.attended_sessions.length > 0
            ? cand.attended_sessions
            : buildFallbackMateriList(cand.earned_jp, prog.nama_program);
          const snapshot = buildCertificateSnapshot({
            nomorSertifikat: nomor,
            issuedAt,
            candidate: {
              user_id: cand.user_id,
              nama: cand.nama,
              nip: cand.nip,
              sekolah: cand.sekolah,
              mata_pelajaran: cand.mata_pelajaran,
              recipient_role: 'PESERTA AKTIF',
            },
            activity: {
              id: 0,
              nama_kegiatan: prog.nama_program,
              jenis_kegiatan: prog.jenis_kegiatan || 'Program Pengembangan Keprofesian Berkelanjutan (PKB)',
              tanggal: dateStr,
              tempat: prog.tempat || orgProfile.alamat_sekretariat || 'Sekretariat KKG',
              alokasi_jp: cand.earned_jp,
              narasumber: prog.narasumber || `Pengawas Pembina & Tim Fasilitator ${orgProfile.nama_kkg || 'KKG'}`,
              cert_theme: prog.cert_theme || 'classic_navy',
              ttd_ketua_nama: ketuaNama,
              ttd_ketua_nip: ketuaNip,
              ttd_ketua_at: issuedAt,
              ttd_pengawas_nama: pengawasNama,
              ttd_pengawas_nip: pengawasNip,
              ttd_pengawas_at: issuedAt,
            },
            materiList,
            signers,
            orgProfile,
            orgCode,
          });
          const signed = await signCertificatePayload(snapshot, secret);
          return { cand, nomor, tokenHash, materiJson: JSON.stringify(materiList), ...signed };
        })
      );

      const insertSql = `
        INSERT INTO sertifikat_manual (
          source_type, program_id, user_id, nomor_sertifikat, token_hash,
          recipient_name, recipient_nip, recipient_school, recipient_mapel, recipient_role,
          judul_kegiatan, jenis_kegiatan, tanggal_mulai, tanggal_selesai, tempat,
          alokasi_jp, narasumber, materi_struktur, cert_theme,
          ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
          ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at,
          status, issued_at, issued_by, snapshot_json, payload_sha256, digital_sig
        ) VALUES ('series', ?, ?, ?, ?, ?, ?, ?, ?, 'PESERTA AKTIF', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'terbit', ?, ?, ?, ?, ?)
      `;

      for (let i = 0; i < prepared.length; i += 25) {
        const chunk = prepared.slice(i, i + 25);
        await c.env.DB.batch(
          chunk.map((p) =>
            c.env.DB.prepare(insertSql).bind(
              programId,
              p.cand.user_id,
              p.nomor,
              p.tokenHash,
              p.cand.nama,
              p.cand.nip,
              p.cand.sekolah,
              p.cand.mata_pelajaran,
              prog.nama_program,
              prog.jenis_kegiatan || 'Program Pengembangan Keprofesian Berkelanjutan (PKB)',
              prog.tanggal_mulai,
              prog.tanggal_selesai,
              prog.tempat || orgProfile.alamat_sekretariat || 'Sekretariat KKG',
              p.cand.earned_jp,
              prog.narasumber || `Pengawas Pembina & Tim Fasilitator ${orgProfile.nama_kkg || 'KKG'}`,
              p.materiJson,
              prog.cert_theme || 'classic_navy',
              ketuaNama,
              ketuaNip,
              issuedAt,
              pengawasNama,
              pengawasNip,
              issuedAt,
              issuedAt,
              user.id,
              p.snapshotJson,
              p.payloadSha256,
              p.digitalSig
            )
          )
        );
      }

      await c.env.DB.prepare(`UPDATE program_sertifikat SET status = 'issued' WHERE id = ?`).bind(programId).run();

      await createAuditLog(c.env.DB, {
        user_id: user.id,
        action: 'SERTIFIKAT_PROGRAM_ISSUE',
        entity_type: 'program_sertifikat',
        entity_id: programId,
        details: { nama_program: prog.nama_program, issued_count: prepared.length },
      });

      return successResponse(c, {
        program_id: programId,
        issued_count: prepared.length,
      }, `${prepared.length} sertifikat program seri berhasil diterbitkan!`);
    } catch (e: any) {
      console.error('Issue certificate program error:', e);
      return Errors.internal(c);
    }
  });
}
