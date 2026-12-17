// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';
import pengawasRoutes from '../src/routes/pengawas';
import adminRoutes from '../src/routes/admin';
import sertifikatRoutes from '../src/routes/sertifikat';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

const ENV_STUB = {
  ENVIRONMENT: 'development',
  ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  CERT_SIGNING_SECRET: 'test-pengawas-cert-secret-0123456789',
};

describe('Ruang Pengawas Mode Routes & Security Boundaries', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    db.sqlite.exec(`
      INSERT INTO sekolah (id, nama, npsn, tipe, kepala_sekolah, is_sekretariat, is_sekolah_penggerak) VALUES
        (901, 'SDN 1 Pengawas Uji', '20210001', 'negeri', 'Ibu Kepala 1', 1, 1),
        (902, 'SDN 2 Pengawas Uji', '20210002', 'negeri', 'Pak Kepala 2', 0, 0);

      INSERT INTO users (id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active) VALUES
        (910, 'Admin Utama', 'admin-pgw@test.id', 'hash', 'admin', 'admin', 'admin', 'SDN 1 Pengawas Uji', 1, 1),
        (911, 'Drs. Pengawas Pembina', 'pengawas-pgw@test.id', 'hash', 'user', 'user', 'pengawas', 'Korwil Wanayasa', 1, 1),
        (912, 'Ketua KKG Gugus', 'ketua-pgw@test.id', 'hash', 'user', 'user', 'ketua_kkg', 'SDN 1 Pengawas Uji', 1, 1),
        (913, 'Operator Sekolah', 'operator-pgw@test.id', 'hash', 'admin', 'operator', 'operator', 'SDN 1 Pengawas Uji', 1, 1),
        (914, 'Guru Biasa', 'guru-pgw@test.id', 'hash', 'user', 'user', 'user', 'SDN 1 Pengawas Uji', 1, 1);

      INSERT INTO sessions (id, user_id, expires_at) VALUES
        ('sess-admin', 910, datetime('now', '+1 day')),
        ('sess-pengawas', 911, datetime('now', '+1 day')),
        ('sess-ketua', 912, datetime('now', '+1 day')),
        ('sess-operator', 913, datetime('now', '+1 day')),
        ('sess-guru', 914, datetime('now', '+1 day'));

      INSERT INTO kegiatan (id, nama_kegiatan, tanggal, tempat, alokasi_jp, approval_status, ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at, created_by) VALUES
        (9101, 'Workshop Deep Learning SD', '2026-12-10', 'SDN 1 Pengawas Uji', 4, 'menunggu_ttd_pengawas', 'Ketua KKG Gugus', '19800101', datetime('now', '-2 hours'), 910),
        (9102, 'Rapat Awal Semester', '2026-12-01', 'SDN 2 Pengawas Uji', 4, 'draft', NULL, NULL, NULL, 910);

      INSERT INTO absensi (kegiatan_id, user_id, status) VALUES
        (9101, 914, 'hadir');

      INSERT INTO sertifikat_presensi (kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status) VALUES
        (9101, 914, 'DRAFT-9101-914', 'draft-token-9101-914', 'Memahami prinsip pembelajaran mendalam.', 'Tantangan manajemen waktu kelas.', 'Menerapkan proyek kolaboratif minggu depan.', 'draft');

      INSERT INTO ai_generation_logs (user_id, user_nama, sekolah, feature_type, mata_pelajaran, created_at) VALUES
        (914, 'Guru Biasa', 'SDN 1 Pengawas Uji', 'ANALISIS_CP', 'Matematika', datetime('now')),
        (914, 'Guru Biasa', 'SDN 1 Pengawas Uji', 'PROGRAM_SEKOLAH', 'literasi', datetime('now')),
        (914, 'Guru Biasa', 'SDN 1 Pengawas Uji', 'ASESMEN', 'IPAS', datetime('now'));
    `);

    app = new Hono();
    app.route('/api/pengawas', pengawasRoutes);
    app.route('/api/admin', adminRoutes);
    app.route('/api/sertifikat', sertifikatRoutes);
  });

  afterEach(() => {
    db.close();
  });

  const req = (path: string, sessionId?: string, opts: { method?: string; body?: any } = {}) => {
    const headers: Record<string, string> = {};
    if (sessionId) headers.Cookie = `session=${sessionId}`;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    return app.request(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    }, { ...ENV_STUB, DB: db as any } as any);
  };

  it('enforces role-based access: 401 guest, 403 guru/operator, 200 pengawas/ketua_kkg/admin', async () => {
    expect((await req('/api/pengawas/overview')).status).toBe(401);
    expect((await req('/api/pengawas/overview', 'sess-guru')).status).toBe(403);
    expect((await req('/api/pengawas/overview', 'sess-operator')).status).toBe(403);

    const pgwRes = await req('/api/pengawas/overview', 'sess-pengawas');
    expect(pgwRes.status).toBe(200);
    const pgwData: any = (await pgwRes.json()).data;
    expect(pgwData.viewer_role).toBe('pengawas');
    expect(pgwData.can_sign_pengawas).toBe(true);
    expect(pgwData.summary.menunggu_ttd_pengawas).toBe(1);
    expect(pgwData.summary.total_sekolah).toBeGreaterThanOrEqual(2);
    const act101 = pgwData.activities.find((a: any) => a.id === 9101);
    expect(act101).toMatchObject({
      id: 9101,
      needs_pengawas_sign: true,
      hadir_count: 1,
      ready_reflection_count: 1,
    });

    const ketuaRes = await req('/api/pengawas/overview', 'sess-ketua');
    expect(ketuaRes.status).toBe(200);
    expect(((await ketuaRes.json()) as any).data.can_sign_pengawas).toBe(false);

    const adminRes = await req('/api/pengawas/overview', 'sess-admin');
    expect(adminRes.status).toBe(200);
    expect(((await adminRes.json()) as any).data.can_sign_pengawas).toBe(true);
  });

  it('keeps Pengawas strictly blocked (403) from /api/admin while granting read-only 6-module AI analytics', async () => {
    expect((await req('/api/admin/dashboard', 'sess-pengawas')).status).toBe(403);
    expect((await req('/api/admin/users', 'sess-pengawas')).status).toBe(403);
    expect((await req('/api/admin/settings', 'sess-pengawas')).status).toBe(403);

    const aiRes = await req('/api/pengawas/analytics/schools?month=all', 'sess-pengawas');
    expect(aiRes.status).toBe(200);
    const aiData: any = (await aiRes.json()).data;
    expect(aiData.summary.total_generations).toBe(3);
    expect(aiData.summary.total_cp).toBe(1);
    expect(aiData.summary.total_program).toBe(1);
    expect(aiData.summary.total_asesmen).toBe(1);
    expect(aiData.summary.total_other).toBe(0);

    const sdn1 = aiData.leaderboard.find((s: any) => s.nama === 'SDN 1 Pengawas Uji');
    expect(sdn1.total_all).toBe(3);
    expect(sdn1.teachers).toHaveLength(1);
    expect(sdn1.teachers[0].nama).toBe('Guru Biasa');
  });

  it('allows Pengawas to set their own 6-digit PIN and directly sign pending certificate activity', async () => {
    const savePinRes = await req('/api/sertifikat/signers/pengawas', 'sess-pengawas', {
      method: 'PUT',
      body: {
        nama_gelar: 'Drs. Pengawas Pembina, M.Pd.',
        nip: '197001011995011001',
        jabatan: 'Pengawas Pembina SD',
        instansi: 'Korwil Wanayasa',
        pin: '654321',
      },
    });
    expect(savePinRes.status).toBe(200);

    // Wrong PIN must be rejected
    const wrongPinRes = await req('/api/sertifikat/kegiatan/9101/sign-pengawas', 'sess-pengawas', {
      method: 'POST',
      body: { ttd_nama: 'Drs. Pengawas Pembina, M.Pd.', pin: '000000' },
    });
    expect(wrongPinRes.status).toBe(403);

    // Correct PIN succeeds and issues certificate
    const signRes = await req('/api/sertifikat/kegiatan/9101/sign-pengawas', 'sess-pengawas', {
      method: 'POST',
      body: { ttd_nama: 'Drs. Pengawas Pembina, M.Pd.', ttd_nip: '197001011995011001', pin: '654321' },
    });
    expect(signRes.status).toBe(200);
    const signJson: any = await signRes.json();
    expect(signJson.data.sertifikat_issued).toBe(1);

    // Overview queue now shows 0 pending and 1 issued certificate
    const ovAfter: any = (await (await req('/api/pengawas/overview', 'sess-pengawas')).json()).data;
    expect(ovAfter.summary.menunggu_ttd_pengawas).toBe(0);
    expect(ovAfter.summary.disetujui_count).toBe(1);
    expect(ovAfter.summary.total_sertifikat_terbit).toBe(1);
  });
});
