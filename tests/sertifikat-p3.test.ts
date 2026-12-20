// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import sertifikatRoutes from '../src/routes/sertifikat';
import { issueForActivity } from '../src/lib/certificate-issuance';
import { hashSignerPin } from '../src/lib/certificate-crypto';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

const SIGNING_SECRET = 'test-p3-cert-signing-secret-32chars-ok';

describe('Sertifikat Paket P3 — Portofolio Guru, Rekap Pengurus, Manual/Bulk, dan Seri Multi-Pertemuan', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;

  const envObj = () => ({
    DB: db as any,
    CERT_SIGNING_SECRET: SIGNING_SECRET,
    ENCRYPTION_KEY: 'test-encryption-key-for-p3-suite',
    ENVIRONMENT: 'production',
  });

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, nip, sekolah, mata_pelajaran, is_approved, is_active) VALUES
        (901, 'Admin KKG', 'admin901@test.local', 'h', 'admin', 'admin', 'admin', '197501012000011001', 'SDN 1 Wanayasa', 'Guru Kelas', 1, 1),
        (902, 'Ketua KKG, M.Pd', 'ketua902@test.local', 'h', 'user', 'user', 'ketua_kkg', '197905152005011002', 'SDN 2 Nangerang', 'Guru Kelas', 1, 1),
        (903, 'Pengawas Pembina, M.M.Pd', 'pengawas903@test.local', 'h', 'user', 'user', 'pengawas', '196803121992031005', 'Disdik Purwakarta', 'Pengawas', 1, 1),
        (904, 'Ibu Rina, S.Pd', 'rina904@test.local', 'h', 'user', 'user', 'user', '198804042012012004', 'SDN 1 Sukadami', 'Guru Kelas 5', 1, 1),
        (905, 'Pak Budi, S.Pd', 'budi905@test.local', 'h', 'user', 'user', 'user', '198905052013011005', 'SDN 3 Wanayasa', 'Guru PJOK', 1, 1),
        (906, 'Ibu Sari, S.Pd', 'sari906@test.local', 'h', 'user', 'user', 'user', '199006062014012006', 'SDN 2 Wanayasa', 'Guru Kelas 3', 1, 1);

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_admin', 901, datetime('now', '+1 day')),
        ('sess_ketua', 902, datetime('now', '+1 day')),
        ('sess_pengawas', 903, datetime('now', '+1 day')),
        ('sess_rina', 904, datetime('now', '+1 day')),
        ('sess_budi', 905, datetime('now', '+1 day')),
        ('sess_sari', 906, datetime('now', '+1 day'));

      INSERT INTO signer_profiles(role_type, user_id, nama_gelar, nip, jabatan, instansi) VALUES
        ('ketua_kkg', 902, 'Ketua KKG, M.Pd', '197905152005011002', 'Ketua KKG Gugus 3', 'KKG Gugus 3 Wanayasa'),
        ('pengawas', 903, 'Pengawas Pembina, M.M.Pd', '196803121992031005', 'Pengawas Pembina SD', 'Dinas Pendidikan Purwakarta');
    `);

    app = new Hono();
    app.route('/api/sertifikat', sertifikatRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('teacher portfolio /saya/summary unifies presensi + manual + series, calculates total_jp/years, and exposes accurate 4-step pending checklist', async () => {
    // 1. Kegiatan 1 (ready & issued, 4 JP) + Kegiatan 2 (attended, no reflection yet) + Kegiatan 3 (reflection done, ketua signed, waiting pengawas)
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, tempat, alokasi_jp, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at) VALUES
        (701, 'Workshop Asesmen Formatif', '2026-08-12', 'SDN 1 Wanayasa', 4, 'Ketua KKG, M.Pd', '2026-08-12', 'Pengawas Pembina, M.M.Pd', '2026-08-12'),
        (702, 'Bimtek Numerasi SD', '2026-09-05', 'SDN 2 Wanayasa', 6, NULL, NULL, NULL, NULL),
        (703, 'Desiminasi Kurikulum', '2026-10-01', 'SDN 3 Wanayasa', 4, 'Ketua KKG, M.Pd', '2026-10-01', NULL, NULL);

      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES
        (701, 904, 'hadir'),
        (702, 904, 'hadir'),
        (703, 904, 'hadir');

      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status) VALUES
        (701, 904, 'DRAFT-701-904', 'tok701rina', 'Konsep 1', 'Tantangan 1', 'Aksi 1', 'draft'),
        (703, 904, 'DRAFT-703-904', 'tok703rina', 'Konsep 3', 'Tantangan 3', 'Aksi 3', 'draft');
    `);

    const issuedCount = await issueForActivity(db as any, 701, envObj());
    expect(issuedCount).toBe(1);

    // 2. Also issue a Manual Narasumber certificate (8 JP) linked to user_id 904 in 2025
    // Ketua KKG alone must NOT bypass Pengawas dual sign-off on instant manual issuance
    const blockedManualRes = await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Bimtek Kurikulum Merdeka',
        tanggal_mulai: '2025-08-17',
        alokasi_jp: 8,
        recipient_name: 'Ibu Rina, S.Pd',
      }),
    }, envObj());
    expect(blockedManualRes.status).toBe(403);

    // Admin alone WITHOUT an active Pengawas PIN must also be rejected (fail-closed SoD)
    const adminNoPinRes = await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: 904,
        recipient_name: 'Ibu Rina, S.Pd',
        judul_kegiatan: 'Berbagi Praktik Baik Literasi',
        tanggal_mulai: '2025-11-20',
        alokasi_jp: 8,
      }),
    }, envObj());
    expect(adminNoPinRes.status).toBe(403);

    // Pengawas directly authorized to issue instant dual-signed manual certificate
    const manualRes = await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: 904,
        recipient_name: 'Ibu Rina, S.Pd',
        recipient_nip: '198804042012012004',
        recipient_school: 'SDN 1 Sukadami',
        recipient_role: 'NARASUMBER',
        judul_kegiatan: 'Berbagi Praktik Baik Literasi',
        tanggal_mulai: '2025-11-20',
        alokasi_jp: 8,
      }),
    }, envObj());
    expect(manualRes.status).toBe(201);

    const summaryRes = await app.request('/api/sertifikat/saya/summary', {
      headers: { Cookie: 'session=sess_rina' },
    }, envObj());
    expect(summaryRes.status).toBe(200);
    const body: any = await summaryRes.json();
    const d = body.data;

    expect(d.total_certificates).toBe(2);
    expect(d.total_jp).toBe(12); // 4 JP presensi + 8 JP manual
    expect(d.years).toEqual(['2026', '2025']);
    expect(d.issued.some((x: any) => x.source === 'presensi' && x.nama_kegiatan === 'Workshop Asesmen Formatif')).toBe(true);
    expect(d.issued.some((x: any) => x.source === 'manual' && x.recipient_role === 'NARASUMBER')).toBe(true);

    expect(d.pending_count).toBe(2);
    const p702 = d.pending.find((x: any) => x.kegiatan_id === 702);
    const p703 = d.pending.find((x: any) => x.kegiatan_id === 703);
    expect(p702).toMatchObject({
      has_attended: true,
      has_reflection: false,
      has_ketua_sign: false,
      has_pengawas_sign: false,
      next_step: 'isi_refleksi',
    });
    expect(p703).toMatchObject({
      has_attended: true,
      has_reflection: true,
      has_ketua_sign: true,
      has_pengawas_sign: false,
      next_step: 'menunggu_pengawas',
    });
  });

  it('admin/pengawas /admin/recap/:kegiatanId reports terbit, menunggu_pengesahan, belum_refleksi, and revoked accurately with RBAC enforcement', async () => {
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, tempat, alokasi_jp, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at) VALUES
        (710, 'Lokakarya Modul Ajar', '2026-09-10', 'SDN 1 Wanayasa', 4, 'Ketua KKG, M.Pd', '2026-09-10', 'Pengawas Pembina, M.M.Pd', '2026-09-10');

      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES
        (710, 904, 'hadir'),
        (710, 905, 'hadir'),
        (710, 906, 'hadir');

      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status) VALUES
        (710, 904, 'DRAFT-710-904', 'tok710rina', 'K', 'T', 'R', 'draft'),
        (710, 905, 'DRAFT-710-905', 'tok710budi', 'K', 'T', 'R', 'draft');
    `);

    await issueForActivity(db as any, 710, envObj());

    // Revoke Budi's certificate
    const budiCert: any = db.sqlite.prepare(`SELECT id FROM sertifikat_presensi WHERE kegiatan_id = 710 AND user_id = 905`).get();
    expect((await app.request(`/api/sertifikat/${budiCert.id}/revoke`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Salah input data peserta' }),
    }, envObj())).status).toBe(200);

    // Regular teacher cannot view recap -> 403
    expect((await app.request('/api/sertifikat/admin/recap/710', {
      headers: { Cookie: 'session=sess_rina' },
    }, envObj())).status).toBe(403);

    // Pengawas can view recap -> 200
    const recapRes = await app.request('/api/sertifikat/admin/recap/710', {
      headers: { Cookie: 'session=sess_pengawas' },
    }, envObj());
    expect(recapRes.status).toBe(200);
    const recap: any = ((await recapRes.json()) as any).data;

    expect(recap.stats).toEqual({
      total_hadir: 3,
      terbit: 1,
      menunggu_pengesahan: 0,
      belum_refleksi: 1,
      revoked: 1,
    });
    expect(recap.items.find((i: any) => i.user_id === 904).status).toBe('terbit');
    expect(recap.items.find((i: any) => i.user_id === 905).status).toBe('revoked');
    expect(recap.items.find((i: any) => i.user_id === 906).status).toBe('belum_refleksi');
  });

  it('manual & bulk issuance assigns collision-free year-scoped numbers, verifies HMAC via /verify and /detail, and supports manual revocation', async () => {
    // Pre-issue 1 presensi certificate in 2026 so high-water mark starts at 001
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at) VALUES
        (720, 'Rapat Kerja KKG', '2026-03-10', 4, 'Ketua', '2026-03-10', 'Pengawas', '2026-03-10');
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (720, 904, 'hadir');
      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status)
        VALUES (720, 904, 'DRAFT-720-904', 'tok720rina', 'K', 'T', 'R', 'draft');
    `);
    await issueForActivity(db as any, 720, envObj());

    // Fail-closed SoD: Admin cannot bulk-issue when Pengawas PIN is unset
    const bulkNoPinRes = await app.request('/api/sertifikat/bulk', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Seminar Nasional Pendidikan Dasar',
        tanggal_mulai: '2026-04-15',
        alokasi_jp: 6,
        recipients: [{ recipient_name: 'Dr. Narasumber Eksternal, M.Pd', recipient_role: 'NARASUMBER' }],
      }),
    }, envObj());
    expect(bulkNoPinRes.status).toBe(403);

    // Pengawas activates 6-digit PIN -> Admin can bulk-issue ONLY with valid Pengawas PIN
    const pengawasPinHash = await hashSignerPin('654321');
    db.sqlite.prepare(`UPDATE signer_profiles SET pin_hash = ? WHERE role_type = 'pengawas'`).run(pengawasPinHash);

    // Bulk issue 2 external recipients (Narasumber + Moderator) in 2026 -> must receive 002 and 003
    const bulkRes = await app.request('/api/sertifikat/bulk', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Seminar Nasional Pendidikan Dasar',
        jenis_kegiatan: 'Seminar Pendidikan',
        tanggal_mulai: '2026-04-15',
        tempat: 'Aula Dinas Pendidikan',
        alokasi_jp: 6,
        cert_theme: 'modern_charcoal',
        pin: '654321',
        recipients: [
          { recipient_name: 'Dr. Narasumber Eksternal, M.Pd', recipient_nip: '197001011995011001', recipient_school: 'UPI Bandung', recipient_role: 'NARASUMBER' },
          { recipient_name: 'Moderator Tamu, S.Pd', recipient_school: 'BBGP Jabar', recipient_role: 'MODERATOR' },
        ],
      }),
    }, envObj());
    expect(bulkRes.status).toBe(201);
    const bulkJson: any = await bulkRes.json();
    expect(bulkJson.data.count).toBe(2);
    const [cert1, cert2] = bulkJson.data.certificates;
    expect(cert1.nomor_sertifikat).toMatch(/^421\.2\/002\/.+\/IV\/2026$/);
    expect(cert2.nomor_sertifikat).toMatch(/^421\.2\/003\/.+\/IV\/2026$/);

    // Admin can open /detail/:token for external manual cert
    const detailRes = await app.request(`/api/sertifikat/detail/${cert1.token_hash}`, {
      headers: { Cookie: 'session=sess_admin' },
    }, envObj());
    expect(detailRes.status).toBe(200);
    const detail: any = ((await detailRes.json()) as any).data;
    expect(detail.nama_guru).toBe('Dr. Narasumber Eksternal, M.Pd');
    expect(detail.recipient_role).toBe('NARASUMBER');
    expect(detail.crypto_verified).toBe(true);
    expect(detail.cert_theme).toBe('modern_charcoal');

    // Public /verify?q= validates manual cert with crypto_verified: true
    const verifyRes = await app.request(`/api/sertifikat/verify?q=${encodeURIComponent(cert1.nomor_sertifikat)}`, {}, envObj());
    expect(verifyRes.status).toBe(200);
    const verifyJson: any = await verifyRes.json();
    expect(verifyJson.data.valid).toBe(true);
    expect(verifyJson.data.crypto_verified).toBe(true);
    expect(verifyJson.data.sertifikat.nama_peserta).toBe('Dr. Narasumber Eksternal, M.Pd');

    // Admin lists manual certs
    const listRes = await app.request('/api/sertifikat/admin/manual?source=bulk', {
      headers: { Cookie: 'session=sess_admin' },
    }, envObj());
    expect(listRes.status).toBe(200);
    const manualList: any[] = ((await listRes.json()) as any).data;
    expect(manualList.length).toBe(2);

    // Revoke manual cert: ketua_kkg cannot revoke (403); pengawas/admin can revoke using { source: 'manual', reason }
    const manualRow: any = db.sqlite.prepare(`SELECT id FROM sertifikat_manual WHERE token_hash = ?`).get(cert1.token_hash);
    const forbiddenRevoke = await app.request(`/api/sertifikat/${manualRow.id}/revoke`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'manual', reason: 'Perubahan jadwal seminar eksternal' }),
    }, envObj());
    expect(forbiddenRevoke.status).toBe(403);

    const revokeRes = await app.request(`/api/sertifikat/${manualRow.id}/revoke`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: 'manual', reason: 'Perubahan jadwal seminar eksternal' }),
    }, envObj());
    expect(revokeRes.status).toBe(200);

    const verifyAfterRevoke: any = await (await app.request(`/api/sertifikat/verify?q=${encodeURIComponent(cert1.nomor_sertifikat)}`, {}, envObj())).json();
    expect(verifyAfterRevoke.data.valid).toBe(false);
    expect(verifyAfterRevoke.data.status).toBe('revoked');
    expect(verifyAfterRevoke.data.revoked_reason).toContain('Perubahan jadwal');
  });

  it('multi-session series program evaluates 75% attendance threshold, computes earned_jp, issues idempotently, and appears in teacher portfolio & public verify', async () => {
    // Create 4 sessions x 8 JP = 32 JP total
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp, narasumber) VALUES
        (801, 'Seri 1: Perencanaan Pembelajaran', '2026-07-10', 8, 'Pengawas Pembina'),
        (802, 'Seri 2: Asesmen Diagnostik', '2026-08-10', 8, 'Ketua KKG'),
        (803, 'Seri 3: Pembelajaran Berdiferensiasi', '2026-09-10', 8, 'Fasilitator Guru Penggerak'),
        (804, 'Seri 4: Projek P5 & Refleksi', '2026-10-10', 8, 'Tim KKG');

      -- Rina attends 4/4 (100% -> 32 JP, eligible)
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES
        (801, 904, 'hadir'), (802, 904, 'hadir'), (803, 904, 'hadir'), (804, 904, 'hadir');

      -- Budi attends 3/4 (75% -> 24 JP, eligible)
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES
        (801, 905, 'hadir'), (802, 905, 'hadir'), (803, 905, 'hadir');

      -- Sari attends 2/4 (50% -> 16 JP, NOT eligible for 75% min)
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES
        (801, 906, 'hadir'), (802, 906, 'hadir');
    `);

    const createRes = await app.request('/api/sertifikat/programs', {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_program: 'Diklat PKB Semester Ganjil 32 JP',
        tahun_ajaran: '2026/2027',
        min_attendance_pct: 75,
        cert_theme: 'merdeka_teal',
        kegiatan_ids: [801, 802, 803, 804],
      }),
    }, envObj());
    expect(createRes.status).toBe(201);
    const progId = ((await createRes.json()) as any).data.id;

    // Preview eligibility
    const prevRes = await app.request(`/api/sertifikat/programs/${progId}/preview`, {
      headers: { Cookie: 'session=sess_pengawas' },
    }, envObj());
    expect(prevRes.status).toBe(200);
    const prev: any = ((await prevRes.json()) as any).data;
    expect(prev.total_program_jp).toBe(32);
    expect(prev.eligible_count).toBe(2);
    expect(prev.pending_issue_count).toBe(2);

    const rinaCand = prev.candidates.find((c: any) => c.user_id === 904);
    const budiCand = prev.candidates.find((c: any) => c.user_id === 905);
    const sariCand = prev.candidates.find((c: any) => c.user_id === 906);
    expect(rinaCand).toMatchObject({ attendance_pct: 100, earned_jp: 32, eligible: true, already_issued: false });
    expect(budiCand).toMatchObject({ attendance_pct: 75, earned_jp: 24, eligible: true, already_issued: false });
    expect(sariCand).toMatchObject({ attendance_pct: 50, earned_jp: 16, eligible: false, already_issued: false });

    // Issue series certificates (Pengawas authorized)
    const issueRes = await app.request(`/api/sertifikat/programs/${progId}/issue`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas' },
    }, envObj());
    expect(issueRes.status).toBe(200);
    expect(((await issueRes.json()) as any).data.issued_count).toBe(2);

    // Re-running issue is idempotent -> 0 new certificates
    const reissueRes = await app.request(`/api/sertifikat/programs/${progId}/issue`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas' },
    }, envObj());
    expect(reissueRes.status).toBe(200);
    expect(((await reissueRes.json()) as any).data.issued_count).toBe(0);

    // Rina sees her 32 JP series certificate in /saya/summary and its detail includes 4 materi rows
    const rinaSummary: any = await (await app.request('/api/sertifikat/saya/summary', {
      headers: { Cookie: 'session=sess_rina' },
    }, envObj())).json();
    const seriesCert = rinaSummary.data.issued.find((x: any) => x.source === 'series');
    expect(seriesCert).toBeTruthy();
    expect(seriesCert.alokasi_jp).toBe(32);

    const detailSeries: any = await (await app.request(`/api/sertifikat/detail/${seriesCert.token_hash}`, {
      headers: { Cookie: 'session=sess_rina' },
    }, envObj())).json();
    const parsedMateri = typeof detailSeries.data.materi_struktur === 'string'
      ? JSON.parse(detailSeries.data.materi_struktur)
      : detailSeries.data.materi_struktur;
    expect(parsedMateri).toHaveLength(4);
    expect(detailSeries.data.crypto_verified).toBe(true);

    // Public verification works for series certificate
    const verifySeries: any = await (await app.request(`/api/sertifikat/verify?q=${encodeURIComponent(seriesCert.nomor_sertifikat)}`, {}, envObj())).json();
    expect(verifySeries.data.valid).toBe(true);
    expect(verifySeries.data.crypto_verified).toBe(true);
    expect(verifySeries.data.sertifikat.alokasi_jp).toBe(32);
  });

  it('enforces P3 frontend quality guards on sertifikat-p3.js', () => {
    const src = readFileSync('public/static/js/pages/sertifikat-p3.js', 'utf8');
    expect(src).toContain('renderPortfolioTabsShell');
    expect(src).toContain('await confirm(');
    expect(src).not.toMatch(/if\s*\(\s*!\s*confirm\s*\(/);
    expect(src).toContain('new Blob(');
    expect(src).toContain('sanitizeCsvCell');
    expect(src).not.toContain('fa-badge-check');
    expect(src).not.toContain('fa-diploma');
  });
});
