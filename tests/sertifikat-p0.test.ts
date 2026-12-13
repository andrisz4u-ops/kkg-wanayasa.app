// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import sertifikatRoutes, { maskNip } from '../src/routes/sertifikat';
import absensiRoutes from '../src/routes/absensi';
import { buildFallbackMateriList, issueCertificate, resolveCertificateOrgCode } from '../src/lib/certificate-issuance';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

describe('Sertifikat Paket P0 — Security, Verification, Anti-Overwrite, Anti-Cascade & Print Guards', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    db.sqlite.exec(`
      PRAGMA ignore_check_constraints = ON;
      INSERT INTO users(id, nama, email, password_hash, role, role_label, nip, sekolah, is_approved, is_active) VALUES
        (701, 'Guru Pemilik, S.Pd', 'pemilik@test.local', 'hash', 'user', 'user', '198501012010011001', 'SDN 1 Wanayasa', 1, 1),
        (702, 'Guru Lain, S.Pd', 'lain@test.local', 'hash', 'user', 'user', '198802022011011002', 'SDN 2 Wanayasa', 1, 1),
        (703, 'Admin KKG', 'admin703@test.local', 'hash', 'admin', 'admin', '197905152005011002', 'SDN 1 Wanayasa', 1, 1),
        (704, 'Operator KKG', 'op704@test.local', 'hash', 'user', 'operator', '199001012015011003', 'SDN 1 Wanayasa', 1, 1),
        (705, 'Pengawas Bina, M.Pd', 'peng705@test.local', 'hash', 'user', 'pengawas', '196803121992031005', 'Disdik Purwakarta', 1, 1);
      PRAGMA ignore_check_constraints = OFF;

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('s_owner', 701, datetime('now', '+1 day')),
        ('s_other', 702, datetime('now', '+1 day')),
        ('s_admin', 703, datetime('now', '+1 day')),
        ('s_operator', 704, datetime('now', '+1 day')),
        ('s_pengawas', 705, datetime('now', '+1 day'));

      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, tempat, alokasi_jp, narasumber, created_by) VALUES
        (501, 'Workshop Kurikulum Merdeka', '2026-10-15', 'SDN 1 Wanayasa', 2, 'Tim KKG', 703),
        (502, 'Kegiatan Terbuka', '2026-10-20', 'SDN 2 Wanayasa', 4, 'Tim KKG', 703);
    `);

    app = new Hono();
    app.route('/api/sertifikat', sertifikatRoutes);
    app.route('/api/absensi', absensiRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('verifies certificate numbers containing slashes via /verify?q=..., masks NIP, and flags revoked status', async () => {
    db.sqlite.exec(`
      UPDATE kegiatan SET
        ttd_ketua_nama='Ketua KKG', ttd_ketua_nip='197905152005011002', ttd_ketua_at='2026-10-15 12:00:00',
        ttd_pengawas_nama='Pengawas Bina', ttd_pengawas_nip='196803121992031005', ttd_pengawas_at='2026-10-15 13:00:00'
      WHERE id = 501;
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (501, 701, 'hadir'), (501, 702, 'hadir');
      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status) VALUES
        (501, 701, '421.2/001/KKG-G3.WNY/X/2026', 'tok-valid-701', 'A', 'B', 'C', 'terbit'),
        (501, 702, '421.2/002/KKG-G3.WNY/X/2026', 'tok-revoked-702', 'A', 'B', 'C', 'revoked');
    `);

    const numRes = await app.request(
      `/api/sertifikat/verify?q=${encodeURIComponent('421.2/001/KKG-G3.WNY/X/2026')}`,
      { method: 'GET' },
      { DB: db }
    );
    expect(numRes.status).toBe(200);
    const numJson: any = await numRes.json();
    expect(numJson.data.valid).toBe(true);
    expect(numJson.data.sertifikat.nomor_sertifikat).toBe('421.2/001/KKG-G3.WNY/X/2026');
    expect(numJson.data.sertifikat.nip_peserta).toBe(maskNip('198501012010011001'));
    expect(numJson.data.sertifikat.nip_peserta).toContain('********');
    expect(numJson.data.sertifikat.disahkan_oleh.ketua_kkg.nip).toContain('********');

    const revRes = await app.request(
      `/api/sertifikat/verify?q=${encodeURIComponent('421.2/002/KKG-G3.WNY/X/2026')}`,
      { method: 'GET' },
      { DB: db }
    );
    const revJson: any = await revRes.json();
    expect(revJson.data.valid).toBe(false);
    expect(revJson.data.status).toBe('revoked');
    expect(revJson.data.message).toMatch(/DICABUT/i);
  });

  it('protects /detail/:token with session auth, owner/admin RBAC, and rejects draft/revoked certificates', async () => {
    db.sqlite.exec(`
      UPDATE kegiatan SET
        ttd_ketua_nama='Ketua KKG', ttd_ketua_at='2026-10-15 12:00:00',
        ttd_pengawas_nama='Pengawas Bina', ttd_pengawas_at='2026-10-15 13:00:00'
      WHERE id = 501;
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (501, 701, 'hadir'), (502, 701, 'hadir'), (501, 702, 'hadir');
      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status) VALUES
        (501, 701, '421.2/001/KKG-G3.WNY/X/2026', 'tok-owner-terbit', 'A', 'B', 'C', 'terbit'),
        (502, 701, 'DRAFT-701', 'tok-owner-draft', 'A', 'B', 'C', 'draft'),
        (501, 702, '421.2/002/KKG-G3.WNY/X/2026', 'tok-other-revoked', 'A', 'B', 'C', 'revoked');
    `);

    // Unauthenticated -> 401
    expect((await app.request('/api/sertifikat/detail/tok-owner-terbit', {}, { DB: db })).status).toBe(401);
    // Another regular teacher (IDOR) -> 403
    expect((await app.request('/api/sertifikat/detail/tok-owner-terbit', { headers: { Cookie: 'session=s_other' } }, { DB: db })).status).toBe(403);
    // Owner accessing draft -> 403
    expect((await app.request('/api/sertifikat/detail/tok-owner-draft', { headers: { Cookie: 'session=s_owner' } }, { DB: db })).status).toBe(403);
    // Admin accessing revoked -> 403
    expect((await app.request('/api/sertifikat/detail/tok-other-revoked', { headers: { Cookie: 'session=s_admin' } }, { DB: db })).status).toBe(403);
    // Owner accessing issued -> 200 with exact fallback JP sum (alokasi_jp = 2 -> 1+1 = 2 JP!)
    const ownerRes = await app.request('/api/sertifikat/detail/tok-owner-terbit', { headers: { Cookie: 'session=s_owner' } }, { DB: db });
    expect(ownerRes.status).toBe(200);
    const ownerJson: any = await ownerRes.json();
    const sumJp = ownerJson.data.materi_list.reduce((acc: number, m: any) => acc + m.jp, 0);
    expect(sumJp).toBe(2);
    // Pengawas viewing all -> 200
    expect((await app.request('/api/sertifikat/detail/tok-owner-terbit', { headers: { Cookie: 'session=s_pengawas' } }, { DB: db })).status).toBe(200);
  });

  it('prevents retroactive signature overwrite, locks presensi on both sign endpoints, returns sertifikat_issued on reverse order, and logs audit trail', async () => {
    db.sqlite.exec(`
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (501, 701, 'hadir');
      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status)
      VALUES (501, 701, 'DRAFT-701', 'tok-rev-order', 'A', 'B', 'C', 'draft');
    `);

    // Pengawas signs FIRST -> locks is_locked = 1
    const signP = await app.request('/api/sertifikat/kegiatan/501/sign-pengawas', {
      method: 'POST',
      headers: { Cookie: 'session=s_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Pengawas Bina, M.Pd', ttd_nip: '196803121992031005' }),
    }, { DB: db });
    expect(signP.status).toBe(200);
    expect((db.sqlite.prepare('SELECT is_locked FROM kegiatan WHERE id = 501').get() as any).is_locked).toBe(1);

    // Re-signing Pengawas is blocked with 409
    const reSignP = await app.request('/api/sertifikat/kegiatan/501/sign-pengawas', {
      method: 'POST',
      headers: { Cookie: 'session=s_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Fake Pengawas' }),
    }, { DB: db });
    expect(reSignP.status).toBe(409);

    // Ketua signs SECOND -> returns sertifikat_issued = 1
    const signK = await app.request('/api/sertifikat/kegiatan/501/sign-ketua', {
      method: 'POST',
      headers: { Cookie: 'session=s_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Ketua KKG, M.Pd', ttd_nip: '197905152005011002' }),
    }, { DB: db });
    expect(signK.status).toBe(200);
    expect(((await signK.json()) as any).data.sertifikat_issued).toBe(1);

    // Re-signing Ketua is blocked with 409
    const reSignK = await app.request('/api/sertifikat/kegiatan/501/sign-ketua', {
      method: 'POST',
      headers: { Cookie: 'session=s_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Fake Ketua' }),
    }, { DB: db });
    expect(reSignK.status).toBe(409);

    // Audit trail recorded both actions
    const logs = db.sqlite.prepare(`SELECT action FROM audit_logs WHERE entity_type='kegiatan' AND entity_id=501`).all() as any[];
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['SERTIFIKAT_SIGN_PENGAWAS', 'SERTIFIKAT_SIGN_KETUA']));

    // Deleting locked / certified kegiatan is blocked with 409 (prevents ON DELETE CASCADE destruction)
    const delBlocked = await app.request('/api/absensi/kegiatan/501', {
      method: 'DELETE',
      headers: { Cookie: 'session=s_admin' },
    }, { DB: db });
    expect(delBlocked.status).toBe(409);

    // Deleting unlocked uncertified kegiatan succeeds for strict admin, blocked for operator
    expect((await app.request('/api/absensi/kegiatan/502', { method: 'DELETE', headers: { Cookie: 'session=s_operator' } }, { DB: db })).status).toBe(403);
    expect((await app.request('/api/absensi/kegiatan/502', { method: 'DELETE', headers: { Cookie: 'session=s_admin' } }, { DB: db })).status).toBe(200);
  });

  it('derives dynamic org code per cluster and computes exact fallback JP sums across all alokasi_jp values', async () => {
    for (const jp of [1, 2, 3, 4, 8, 32]) {
      const list = buildFallbackMateriList(jp, 'Topik Uji');
      expect(list.reduce((s, x) => s + x.jp, 0)).toBe(jp);
    }

    db.sqlite.exec(`INSERT OR REPLACE INTO settings(key, value) VALUES ('kode_surat_kkg', 'KKG-G2.KRP');`);
    expect(await resolveCertificateOrgCode(db as any)).toBe('KKG-G2.KRP');

    db.sqlite.exec(`
      UPDATE kegiatan SET ttd_ketua_at='2026-10-15', ttd_pengawas_at='2026-10-15' WHERE id=501;
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (501, 701, 'hadir');
      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status)
      VALUES (501, 701, 'DRAFT-KRP', 'tok-krp', 'A', 'B', 'C', 'draft');
    `);
    const issued = await issueCertificate(db as any, 501, 701);
    expect(issued.issued).toBe(true);
    expect(issued.certificate.nomor_sertifikat).toMatch(/^421\.2\/\d{3}\/KKG-G2\.KRP\/X\/2026$/);

    // Operator can create kegiatan with valid alokasi_jp, invalid alokasi_jp rejected
    const badJp = await app.request('/api/absensi/kegiatan', {
      method: 'POST',
      headers: { Cookie: 'session=s_operator', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_kegiatan: 'Bad JP', tanggal: '2026-11-01', alokasi_jp: -5 }),
    }, { DB: db });
    expect(badJp.status).toBe(400);

    const okOp = await app.request('/api/absensi/kegiatan', {
      method: 'POST',
      headers: { Cookie: 'session=s_operator', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_kegiatan: 'Kegiatan Operator', tanggal: '2026-11-01', alokasi_jp: 6 }),
    }, { DB: db });
    expect(okOp.status).toBe(201);
  });

  it('verifies frontend P0 regression guards in sertifikat.js, absensi.js, and main.js', () => {
    const sertSrc = readFileSync('public/static/js/pages/sertifikat.js', 'utf8');
    expect(sertSrc).toContain('size: A4 landscape !important');
    expect(sertSrc).toContain('print-color-adjust: exact !important');
    expect(sertSrc.indexOf('iframe.onload =')).toBeLessThan(sertSrc.indexOf('doc.open()'));
    expect(sertSrc).toContain('/sertifikat/verify?q=${encodeURIComponent(token)}');
    expect(sertSrc).not.toContain('fa-file-certificate');
    expect(sertSrc).not.toContain('fa-shield-check');
    expect(sertSrc).toContain('openUiDialog');

    const absSrc = readFileSync('public/static/js/pages/absensi.js', 'utf8');
    expect(absSrc).toContain("import { previewSertifikat, copyVerifyLink } from './sertifikat.js'");
    expect(absSrc).not.toContain("document.querySelector('.fixed.inset-0')");
    expect(absSrc).not.toContain('fa-file-certificate');
    expect(absSrc).toContain('await confirm(');
    expect(absSrc).not.toContain("onclick=\"openModalRefleksi(");
    expect(absSrc).not.toContain("window.open('/api/absensi/rekap/export");

    const mainSrc = readFileSync('public/static/js/main.js', 'utf8');
    expect(mainSrc).toContain("sertifikat: 'Sertifikat & Portofolio'");
    expect(mainSrc).toContain("verifikasi: 'Verifikasi Sertifikat'");
  });
});
