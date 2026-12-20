/**
 * Ruang Pengawas & Supervisi Routes (Strictly Read-Only Executive Monitoring)
 * Allows Pengawas Pembina (role: pengawas) strictly to inspect:
 * - Certificate sign-off queue & activity attendance
 * - Supervised school directory & participation metrics
 * - 6-module School AI Usage Analytics (shared single source of truth with Admin)
 *
 * All write actions (signing/rejecting certificates, updating own TTD/PIN) are handled
 * through the PIN-protected, audit-logged endpoints in /api/sertifikat.
 */

import { Hono } from 'hono';
import { getCookie, getCurrentUser } from '../lib/auth';
import { getOrganizationSettings } from '../lib/organization';
import { rateLimitMiddleware } from '../lib/ratelimit';
import { Errors, successResponse } from '../lib/response';
import { querySchoolAiAnalytics } from '../lib/school-analytics';
import type { AppBindings, AppVariables } from '../types/env';

const pengawas = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

const PENGAWAS_DASHBOARD_ROLES = ['pengawas'] as const;

function getEffectiveRole(user: any): string {
  return String(user?.role_extended || user?.role_label || user?.role || '').trim().toLowerCase();
}

const requirePengawasAccess = async (c: any, next: () => Promise<void>) => {
  const sessionId = getCookie(c.req.header('Cookie'), 'session')
    || c.req.header('x-session-id')
    || c.req.header('authorization')?.replace(/^Bearer\s+/i, '');
  const user: any = await getCurrentUser(c.env.DB, sessionId);

  if (!user) {
    return Errors.unauthorized(c);
  }

  const effectiveRole = getEffectiveRole(user);
  if (!PENGAWAS_DASHBOARD_ROLES.includes(effectiveRole as any)) {
    return Errors.forbidden(c, 'Halaman Ruang Pengawas khusus untuk akun Pengawas Pembina');
  }

  c.set('user', user);
  await next();
};

pengawas.use('/*', requirePengawasAccess);
pengawas.use('/*', rateLimitMiddleware({
  windowMs: 60 * 1000,
  maxRequests: 100,
  keyPrefix: 'pengawas',
}));

function isMissingSchemaError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('no such column') || msg.includes('no such table');
}

// GET /api/pengawas/overview — Executive supervision snapshot (read-only)
pengawas.get('/overview', async (c) => {
  try {
    const user = c.get('user');
    const viewerRole = getEffectiveRole(user);
    const db = c.env.DB;

    const rawLimit = parseInt(c.req.query('limit') || '50', 10);
    const pageLimit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : 50;
    const rawOffset = parseInt(c.req.query('offset') || '0', 10);
    const pageOffset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;

    // Dedicated full-table KPI aggregation (unbounded, NEVER truncated by LIMIT 50)
    const queryKegiatanKpiTotals = async () => {
      try {
        return await db.prepare(`
          SELECT
            COUNT(*) as total_kegiatan,
            COALESCE(SUM(CASE
              WHEN ttd_ketua_at IS NOT NULL
               AND ttd_pengawas_at IS NULL
               AND COALESCE(approval_status, '') != 'ditolak'
              THEN 1 ELSE 0
            END), 0) as menunggu_ttd_pengawas,
            COALESCE(SUM(CASE
              WHEN ttd_ketua_at IS NULL
               AND COALESCE(approval_status, '') != 'ditolak'
              THEN 1 ELSE 0
            END), 0) as menunggu_ttd_ketua,
            COALESCE(SUM(CASE
              WHEN ttd_ketua_at IS NOT NULL
               AND ttd_pengawas_at IS NOT NULL
              THEN 1 ELSE 0
            END), 0) as disetujui_count,
            COALESCE(SUM(CASE
              WHEN COALESCE(approval_status, '') = 'ditolak'
              THEN 1 ELSE 0
            END), 0) as ditolak_count
          FROM kegiatan
        `).first();
      } catch (err) {
        if (!isMissingSchemaError(err)) throw err;
        return await db.prepare(`
          SELECT
            COUNT(*) as total_kegiatan,
            COALESCE(SUM(CASE WHEN ttd_ketua_at IS NOT NULL AND ttd_pengawas_at IS NULL THEN 1 ELSE 0 END), 0) as menunggu_ttd_pengawas,
            COALESCE(SUM(CASE WHEN ttd_ketua_at IS NULL THEN 1 ELSE 0 END), 0) as menunggu_ttd_ketua,
            COALESCE(SUM(CASE WHEN ttd_ketua_at IS NOT NULL AND ttd_pengawas_at IS NOT NULL THEN 1 ELSE 0 END), 0) as disetujui_count,
            0 as ditolak_count
          FROM kegiatan
        `).first();
      }
    };

    const queryKegiatan = async () => {
      try {
        return await db.prepare(`
          SELECT
            k.id,
            k.nama_kegiatan,
            COALESCE(k.jenis_kegiatan, 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)') as jenis_kegiatan,
            k.tanggal,
            k.waktu_mulai,
            k.waktu_selesai,
            k.tempat,
            COALESCE(k.alokasi_jp, 4) as alokasi_jp,
            k.approval_status,
            k.rejection_note,
            k.ttd_ketua_nama,
            k.ttd_ketua_nip,
            k.ttd_ketua_at,
            k.ttd_pengawas_nama,
            k.ttd_pengawas_nip,
            k.ttd_pengawas_at,
            (SELECT COUNT(*) FROM absensi a WHERE a.kegiatan_id = k.id AND a.status = 'hadir') as hadir_count,
            (SELECT COUNT(*) FROM absensi a
              JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
              WHERE a.kegiatan_id = k.id AND a.status = 'hadir'
                AND length(trim(COALESCE(s.refleksi_konsep, ''))) > 0
                AND length(trim(COALESCE(s.refleksi_tantangan, ''))) > 0
                AND length(trim(COALESCE(s.refleksi_rencana_aksi, ''))) > 0
            ) as ready_reflection_count,
            (SELECT COUNT(*) FROM sertifikat_presensi s
              WHERE s.kegiatan_id = k.id AND s.status = 'terbit' AND s.nomor_sertifikat NOT LIKE 'DRAFT-%'
            ) as issued_count
          FROM kegiatan k
          ORDER BY k.tanggal DESC, k.id DESC
          LIMIT ? OFFSET ?
        `).bind(pageLimit, pageOffset).all();
      } catch (err) {
        if (!isMissingSchemaError(err)) throw err;
        return await db.prepare(`
          SELECT
            k.id,
            k.nama_kegiatan,
            'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)' as jenis_kegiatan,
            k.tanggal,
            k.waktu_mulai,
            k.waktu_selesai,
            k.tempat,
            COALESCE(k.alokasi_jp, 4) as alokasi_jp,
            NULL as approval_status,
            NULL as rejection_note,
            k.ttd_ketua_nama,
            k.ttd_ketua_nip,
            k.ttd_ketua_at,
            k.ttd_pengawas_nama,
            k.ttd_pengawas_nip,
            k.ttd_pengawas_at,
            (SELECT COUNT(*) FROM absensi a WHERE a.kegiatan_id = k.id AND a.status = 'hadir') as hadir_count,
            0 as ready_reflection_count,
            (SELECT COUNT(*) FROM sertifikat_presensi s
              WHERE s.kegiatan_id = k.id AND s.status = 'terbit' AND s.nomor_sertifikat NOT LIKE 'DRAFT-%'
            ) as issued_count
          FROM kegiatan k
          ORDER BY k.tanggal DESC, k.id DESC
          LIMIT ? OFFSET ?
        `).bind(pageLimit, pageOffset).all();
      }
    };

    const queryCertTotals = async () => {
      try {
        return await db.prepare(`
          SELECT
            COUNT(*) as total_terbit,
            COALESCE(SUM(COALESCE(k.alokasi_jp, 4)), 0) as total_jp
          FROM sertifikat_presensi s
          LEFT JOIN kegiatan k ON k.id = s.kegiatan_id
          WHERE s.status = 'terbit' AND s.nomor_sertifikat NOT LIKE 'DRAFT-%'
        `).first();
      } catch (err) {
        if (isMissingSchemaError(err)) return { total_terbit: 0, total_jp: 0 };
        throw err;
      }
    };

    const querySchoolsDetail = async () => {
      const [schoolsRes, teacherCountsRes, hadirBySchoolRes, certsBySchoolRes] = await Promise.all([
        db.prepare(`
          SELECT id, nama, npsn, tipe, alamat, kepala_sekolah, is_sekretariat, is_sekolah_penggerak
          FROM sekolah
          ORDER BY nama ASC
        `).all().catch(() => ({ results: [] })),
        db.prepare(`
          SELECT LOWER(TRIM(sekolah)) as k, COUNT(*) as cnt
          FROM users
          WHERE (is_active = 1 OR is_active IS NULL) AND is_approved = 1
            AND COALESCE(TRIM(sekolah), '') != ''
          GROUP BY LOWER(TRIM(sekolah))
        `).all().catch(() => ({ results: [] })),
        db.prepare(`
          SELECT LOWER(TRIM(u.sekolah)) as k, COUNT(*) as cnt
          FROM absensi a
          JOIN users u ON u.id = a.user_id
          WHERE a.status = 'hadir' AND COALESCE(TRIM(u.sekolah), '') != ''
          GROUP BY LOWER(TRIM(u.sekolah))
        `).all().catch(() => ({ results: [] })),
        db.prepare(`
          SELECT LOWER(TRIM(u.sekolah)) as k, COUNT(*) as cnt
          FROM sertifikat_presensi s
          JOIN users u ON u.id = s.user_id
          WHERE s.status = 'terbit' AND s.nomor_sertifikat NOT LIKE 'DRAFT-%'
            AND COALESCE(TRIM(u.sekolah), '') != ''
          GROUP BY LOWER(TRIM(u.sekolah))
        `).all().catch(() => ({ results: [] })),
      ]);

      const tMap = new Map<string, number>();
      (teacherCountsRes.results || []).forEach((r: any) => tMap.set(String(r.k || ''), Number(r.cnt) || 0));
      const hMap = new Map<string, number>();
      (hadirBySchoolRes.results || []).forEach((r: any) => hMap.set(String(r.k || ''), Number(r.cnt) || 0));
      const cMap = new Map<string, number>();
      (certsBySchoolRes.results || []).forEach((r: any) => cMap.set(String(r.k || ''), Number(r.cnt) || 0));

      return (schoolsRes.results || []).map((s: any) => {
        const key = String(s.nama || '').trim().toLowerCase();
        return {
          id: s.id,
          nama: s.nama,
          npsn: s.npsn || '-',
          tipe: s.tipe || 'negeri',
          alamat: s.alamat || '',
          kepala_sekolah: s.kepala_sekolah || '',
          is_sekretariat: s.is_sekretariat === 1,
          is_sekolah_penggerak: s.is_sekolah_penggerak === 1,
          guru_terdaftar: tMap.get(key) || 0,
          hadir_total: hMap.get(key) || 0,
          sertifikat_total: cMap.get(key) || 0,
        };
      });
    };

    const [kegiatanKpi, kegiatanRes, certTotals, totalGuruRow, schoolsSummary, orgSettings, signerPengawasRow] = await Promise.all([
      queryKegiatanKpiTotals(),
      queryKegiatan(),
      queryCertTotals(),
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE (is_active = 1 OR is_active IS NULL) AND is_approved = 1`).first() as Promise<any>,
      querySchoolsDetail(),
      getOrganizationSettings(db),
      db.prepare(`SELECT pin_hash, signature_r2_key, nama_gelar, nip FROM signer_profiles WHERE role_type = 'pengawas'`).first().catch(() => null) as Promise<any>,
    ]);

    const activities = (kegiatanRes.results || []).map((k: any) => {
      const hasKetua = Boolean(k.ttd_ketua_at);
      const hasPengawas = Boolean(k.ttd_pengawas_at);
      const computedStatus = k.approval_status || (
        hasKetua && hasPengawas
          ? 'disetujui'
          : (hasKetua ? 'menunggu_ttd_pengawas' : 'draft')
      );
      return {
        id: Number(k.id),
        nama_kegiatan: String(k.nama_kegiatan || ''),
        jenis_kegiatan: String(k.jenis_kegiatan || ''),
        tanggal: String(k.tanggal || ''),
        waktu_mulai: k.waktu_mulai || null,
        waktu_selesai: k.waktu_selesai || null,
        tempat: k.tempat || '',
        alokasi_jp: Number(k.alokasi_jp) || 4,
        approval_status: computedStatus,
        rejection_note: k.rejection_note || null,
        ttd_ketua_nama: k.ttd_ketua_nama || null,
        ttd_ketua_nip: k.ttd_ketua_nip || null,
        ttd_ketua_at: k.ttd_ketua_at || null,
        ttd_pengawas_nama: k.ttd_pengawas_nama || null,
        ttd_pengawas_nip: k.ttd_pengawas_nip || null,
        ttd_pengawas_at: k.ttd_pengawas_at || null,
        hadir_count: Number(k.hadir_count) || 0,
        ready_reflection_count: Number(k.ready_reflection_count) || 0,
        issued_count: Number(k.issued_count) || 0,
        needs_pengawas_sign: hasKetua && !hasPengawas && computedStatus !== 'ditolak',
      };
    });

    const totalKegiatan = Number((kegiatanKpi as any)?.total_kegiatan || 0);
    const waitingPengawasCount = Number((kegiatanKpi as any)?.menunggu_ttd_pengawas || 0);
    const waitingKetuaCount = Number((kegiatanKpi as any)?.menunggu_ttd_ketua || 0);
    const approvedCount = Number((kegiatanKpi as any)?.disetujui_count || 0);
    const rejectedCount = Number((kegiatanKpi as any)?.ditolak_count || 0);
    const hasPengawasSignature = Boolean(signerPengawasRow?.signature_r2_key && String(signerPengawasRow.signature_r2_key).trim());

    return successResponse(c, {
      viewer_role: viewerRole,
      can_sign_pengawas: viewerRole === 'pengawas',
      pengawas_signer_ready: {
        has_pin: Boolean(signerPengawasRow?.pin_hash && String(signerPengawasRow.pin_hash).trim()),
        has_signature: hasPengawasSignature,
        signature_preview_url: hasPengawasSignature ? '/api/sertifikat/signers/pengawas/preview/signature' : null,
        nama_gelar: String(signerPengawasRow?.nama_gelar || orgSettings.pengawas_nama || '').trim(),
        nip: String(signerPengawasRow?.nip || orgSettings.pengawas_nip || '').trim(),
      },
      summary: {
        total_sekolah: schoolsSummary.length,
        total_guru: Number(totalGuruRow?.cnt || 0),
        total_kegiatan: totalKegiatan,
        total_sertifikat_terbit: Number((certTotals as any)?.total_terbit || 0),
        total_jp_terbit: Number((certTotals as any)?.total_jp || 0),
        menunggu_ttd_pengawas: waitingPengawasCount,
        menunggu_ttd_ketua: waitingKetuaCount,
        disetujui_count: approvedCount,
        ditolak_count: rejectedCount,
      },
      activities,
      activities_pagination: {
        limit: pageLimit,
        offset: pageOffset,
        returned: activities.length,
        total: totalKegiatan,
        has_more: pageOffset + activities.length < totalKegiatan,
      },
      schools_summary: schoolsSummary,
      organisasi: {
        nama_kkg: orgSettings.nama_kkg || 'KKG',
        gugus: orgSettings.gugus || '',
        kecamatan: orgSettings.kecamatan || '',
        kabupaten: orgSettings.kabupaten || '',
        tahun_ajaran: orgSettings.tahun_ajaran || '',
        alamat_sekretariat: orgSettings.alamat_sekretariat || '',
        nama_ketua: orgSettings.nama_ketua || '',
        nip_ketua: orgSettings.nip_ketua || '',
        pengawas_nama: orgSettings.pengawas_nama || '',
        pengawas_nip: orgSettings.pengawas_nip || '',
        pengawas_instansi: orgSettings.pengawas_instansi || 'Pengawas Pembina SD',
      },
    });
  } catch (e: any) {
    console.error('Pengawas overview error:', e);
    return Errors.internal(c);
  }
});

// GET /api/pengawas/analytics/schools — Shared 6-module School AI Analytics (read-only)
pengawas.get('/analytics/schools', async (c) => {
  try {
    const requestedMonth = c.req.query('month');
    const result = await querySchoolAiAnalytics(c.env.DB, requestedMonth);
    if (result.invalidMonth) {
      return Errors.validation(c, 'Format bulan tidak valid (gunakan YYYY-MM atau all)');
    }
    return successResponse(c, result.data);
  } catch (e: any) {
    console.error('Pengawas school analytics error:', e);
    return Errors.internal(c);
  }
});

export default pengawas;
