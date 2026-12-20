// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import authRoutes from '../src/routes/auth';
import profileRoutes from '../src/routes/profile';
import guruRoutes from '../src/routes/guru';
import analisisCpRoutes from '../src/routes/analisis-cp';
import calendarRoutes from '../src/routes/calendar';
import sertifikatRoutes from '../src/routes/sertifikat';
import materiRoutes from '../src/routes/materi';
import filesRoutes from '../src/routes/files';
import notificationsRoutes from '../src/routes/notifications';
import suratRoutes from '../src/routes/surat';
import { createR2GovernanceSnapshot } from '../src/lib/backup-snapshot';
import { getPasswordResetEmailTemplate, getWelcomeEmailTemplate } from '../src/lib/email';
import { hashPassword } from '../src/lib/auth';
import { hasPermission, PERMISSIONS } from '../src/lib/permissions';
import { hashSignerPin } from '../src/lib/certificate-crypto';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

const VALID_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]);

const VALID_RGBA_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
  0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54,
  0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01,
  0x0d, 0x0a, 0x2d, 0xb4,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function createMemoryR2() {
  const store = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  return {
    store,
    async put(key: string, value: any, opts?: any) {
      const bytes = value instanceof Uint8Array
        ? new Uint8Array(value)
        : value instanceof ArrayBuffer
          ? new Uint8Array(value.slice(0))
          : new TextEncoder().encode(String(value));
      store.set(key, { bytes, contentType: opts?.httpMetadata?.contentType });
      return { key, size: bytes.byteLength } as any;
    },
    async get(key: string) {
      const entry = store.get(key);
      if (!entry) return null;
      const copy = new Uint8Array(entry.bytes);
      return {
        key,
        size: entry.bytes.byteLength,
        body: new Response(copy.buffer).body,
        httpMetadata: { contentType: entry.contentType },
        writeHttpMetadata(headers: Headers) {
          if (entry.contentType) headers.set('content-type', entry.contentType);
        },
        async arrayBuffer() {
          return entry.bytes.buffer.slice(entry.bytes.byteOffset, entry.bytes.byteOffset + entry.bytes.byteLength);
        },
      } as any;
    },
    async delete(key: string) {
      store.delete(key);
    },
  } as any;
}

describe('Paket A P0 Security, Data Integrity & SoD Regressions', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let r2: ReturnType<typeof createMemoryR2>;
  let app: Hono<any>;

  const envObj = () => ({
    DB: db as any,
    STORAGE: r2 as any,
    CERT_SIGNING_SECRET: 'paket-a-test-signing-secret-32chars!!',
    ENCRYPTION_KEY: 'paket-a-test-encryption-key-32ch',
    ENVIRONMENT: 'production',
  });

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    r2 = createMemoryR2();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, nip, nik, no_hp, sekolah, is_approved, is_active, tenant_id) VALUES
        (1, 'Admin KKG', 'admin@test.id', 'h', 'admin', 'admin', 'admin', '197501012000011001', '3214010101750001', '081111111111', 'SDN 1 Wanayasa', 1, 1, 'kkg-gugus-3-wanayasa'),
        (2, 'Pengawas Pembina', 'pengawas@test.id', 'h', 'user', 'user', 'pengawas', '196803121992031005', NULL, '082222222222', 'Disdik', 1, 1, 'kkg-gugus-3-wanayasa'),
        (3, 'Guru Aktif A', 'gurua@test.id', 'h', 'user', 'user', 'user', '198804042012012004', NULL, '083333333333', 'SDN 2 Wanayasa', 1, 1, 'kkg-gugus-3-wanayasa'),
        (4, 'Guru Aktif B', 'gurub@test.id', 'h', 'user', 'user', 'user', '198905052013011005', NULL, '084444444444', 'SDN 3 Wanayasa', 1, 1, 'kkg-gugus-3-wanayasa'),
        (5, 'Guru Pending', 'pending@test.id', 'h', 'user', 'user', 'user', '199101012015011001', NULL, '085555555555', 'SDN 4 Wanayasa', 0, 1, 'kkg-gugus-3-wanayasa'),
        (6, 'Guru Nonaktif', 'inactive@test.id', 'h', 'user', 'user', 'user', '199201012016011001', NULL, '086666666666', 'SDN 5 Wanayasa', 1, 0, 'kkg-gugus-3-wanayasa');

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_admin', 1, datetime('now', '+1 day')),
        ('sess_pengawas', 2, datetime('now', '+1 day')),
        ('sess_gurua', 3, datetime('now', '+1 day')),
        ('sess_gurub', 4, datetime('now', '+1 day'));
    `);

    app = new Hono();
    app.route('/api/auth', authRoutes);
    app.route('/api/profile', profileRoutes);
    app.route('/api/guru', guruRoutes);
    app.route('/api/analisis-cp', analisisCpRoutes);
    app.route('/api/calendar', calendarRoutes);
    app.route('/api/sertifikat', sertifikatRoutes);
    app.route('/api/materi', materiRoutes);
    app.route('/api/files', filesRoutes);
    app.route('/api/notifications', notificationsRoutes);
    app.route('/api/surat', suratRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('1. Persists NIK on both PUT /api/profile (multipart & JSON) and PUT /api/guru/profile without data loss', async () => {
    const fd = new FormData();
    fd.append('nama', 'Guru Aktif A, S.Pd');
    fd.append('nip', '198804042012012004');
    fd.append('nik', '3214010404880009');
    fd.append('sekolah', 'SDN 2 Wanayasa');
    fd.append('mata_pelajaran', 'Guru Kelas 5');

    const res = await app.request('/api/profile', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_gurua' },
      body: fd,
    }, envObj());
    expect(res.status).toBe(200);
    const rowAfterProfile = db.sqlite.prepare('SELECT nik, nama FROM users WHERE id = 3').get() as any;
    expect(rowAfterProfile.nik).toBe('3214010404880009');

    const fd2 = new FormData();
    fd2.append('nama', 'Guru Aktif B, S.Pd');
    fd2.append('nik', '3214010505890007');
    const res2 = await app.request('/api/guru/profile', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_gurub' },
      body: fd2,
    }, envObj());
    expect(res2.status).toBe(200);
    const rowAfterGuru = db.sqlite.prepare('SELECT nik FROM users WHERE id = 4').get() as any;
    expect(rowAfterGuru.nik).toBe('3214010505890007');
  });

  it('2. D1 Governance Snapshot uses alokasi_jp on kegiatan without falling back and preserves TTD/approval metadata', async () => {
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, tempat, alokasi_jp, approval_status, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at)
      VALUES (501, 'Workshop Kurikulum', '2026-10-20', 'SDN 1', 8, 'disetujui', 'Ketua KKG', '2026-10-20', 'Pengawas SD', '2026-10-20');
    `);

    const record = await createR2GovernanceSnapshot(db as any, r2, 1, 'paket-a-test');
    expect(record.used_fallback_tables).not.toContain('kegiatan');
    expect(record.tables_count).toBeGreaterThanOrEqual(20);

    const saved = r2.store.get(record.r2_key);
    expect(saved).toBeTruthy();
    const parsed = JSON.parse(new TextDecoder().decode(saved.bytes));
    expect(parsed.tables.kegiatan[0]).toMatchObject({
      id: 501,
      alokasi_jp: 8,
      approval_status: 'disetujui',
      ttd_ketua_nama: 'Ketua KKG',
      ttd_pengawas_nama: 'Pengawas SD',
    });
  });

  it('3. Blocks Analisis CP IDOR, anonymous DOCX exports, and cross-user book-profile deletion', async () => {
    db.sqlite.exec(`
      INSERT INTO analisis_cp_history(id, user_id, user_nama, nama_sekolah, mata_pelajaran, jenjang_kelas, fase, tahun_ajaran, total_bab, content_json, is_public)
      VALUES (77, 3, 'Guru Aktif A', 'SDN 2', 'Matematika', 'Kelas 5', 'Fase C', '2026/2027', 4, '{"semesters":[]}', 0);

      INSERT INTO curriculum_standard_chapters(id, mata_pelajaran, jenjang_kelas, buku_judul, chapters_json, created_by)
      VALUES (88, 'Matematika', 'Kelas 5', 'Buku Kustom Guru A', '[]', 3);
    `);

    // Anonymous read & DOCX blocked with 401
    expect((await app.request('/api/analisis-cp/77', {}, envObj())).status).toBe(401);
    expect((await app.request('/api/analisis-cp/docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metadata: {}, semesters: [] }),
    }, envObj())).status).toBe(401);
    expect((await app.request('/api/analisis-cp/77/use', { method: 'POST' }, envObj())).status).toBe(401);

    // Other teacher blocked from private document (IDOR) -> 403
    expect((await app.request('/api/analisis-cp/77', {
      headers: { Cookie: 'session=sess_gurub' },
    }, envObj())).status).toBe(403);

    // Owner can read private document -> 200
    expect((await app.request('/api/analisis-cp/77', {
      headers: { Cookie: 'session=sess_gurua' },
    }, envObj())).status).toBe(200);

    // Non-owner cannot delete Guru A's custom book profile -> 403
    expect((await app.request('/api/analisis-cp/book-profiles/88', {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_gurub' },
    }, envObj())).status).toBe(403);

    // Owner can delete own book profile -> 200
    expect((await app.request('/api/analisis-cp/book-profiles/88', {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_gurua' },
    }, envObj())).status).toBe(200);
  });

  it('4. Protects Direktori Guru privacy: requires login, excludes pending/inactive, strips no_hp, masks NIP for regular teachers', async () => {
    expect((await app.request('/api/guru', {}, envObj())).status).toBe(401);
    expect((await app.request('/api/guru/3', {}, envObj())).status).toBe(401);

    // Public summary excludes pending & inactive users (only 4 active approved users)
    const pubSum: any = await (await app.request('/api/guru/public-summary', {}, envObj())).json();
    expect(pubSum.data.total).toBe(4);

    // Regular member directory read
    const memberRes = await app.request('/api/guru', {
      headers: { Cookie: 'session=sess_gurua' },
    }, envObj());
    expect(memberRes.status).toBe(200);
    const list: any[] = ((await memberRes.json()) as any).data;
    expect(list.map(u => u.id)).not.toContain(5); // Pending hidden
    expect(list.map(u => u.id)).not.toContain(6); // Inactive hidden
    for (const u of list) {
      expect(u.no_hp).toBeUndefined();
    }
    const guruB = list.find(u => u.id === 4);
    const guruA = list.find(u => u.id === 3);
    expect(guruB.nip).toContain('•'); // Masked for other teacher
    expect(guruA.nip).toBe('198804042012012004'); // Full for self

    // Searching by phone number yields 0 results
    const phoneSearch: any = await (await app.request('/api/guru?search=08444444', {
      headers: { Cookie: 'session=sess_gurua' },
    }, envObj())).json();
    expect(phoneSearch.data).toHaveLength(0);
  });

  it('5. Enforces Calendar XSS validation, official POST RBAC, and public metadata sanitization', async () => {
    // Regular teacher cannot create official calendar events
    expect((await app.request('/api/calendar/events', {
      method: 'POST',
      headers: { Cookie: 'session=sess_gurua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Event Guru', start_date: '2026-10-10' }),
    }, envObj())).status).toBe(403);

    // XSS color payload rejected by backend
    expect((await app.request('/api/calendar/events', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'XSS Test', start_date: '2026-10-10', color: '#fff;background:url(javascript:alert(1))' }),
    }, envObj())).status).toBe(400);

    // Valid create by admin
    expect((await app.request('/api/calendar/events', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Rapat KKG Resmi', start_date: '2026-10-10', start_time: '08:00', color: '#10B981' }),
    }, envObj())).status).toBe(201);

    // Unauthenticated public GET strips creator_name & created_by
    const pubEvents: any = await (await app.request('/api/calendar/events', {}, envObj())).json();
    expect(pubEvents.data).toHaveLength(1);
    expect(pubEvents.data[0].creator_name).toBeUndefined();
    expect(pubEvents.data[0].created_by).toBeUndefined();
  });

  it('6. Enforces strict Pengawas SoD (Admin cannot sign-pengawas, upload Pengawas PNG, set Pengawas PIN, or bypass active Pengawas PIN on P3)', async () => {
    expect(hasPermission('admin', PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS)).toBe(false);
    expect(hasPermission('super_admin', PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS)).toBe(false);
    expect(hasPermission('pengawas', PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS)).toBe(true);

    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp) VALUES (601, 'Bimtek SoD', '2026-10-12', 4);
    `);

    // Admin blocked from signing as Pengawas
    expect((await app.request('/api/sertifikat/kegiatan/601/sign-pengawas', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Admin Menyamar' }),
    }, envObj())).status).toBe(403);

    // Admin blocked from setting Pengawas PIN (even when unset!)
    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Pengawas Pembina', pin: '123456' }),
    }, envObj())).status).toBe(403);

    // Admin blocked from uploading Pengawas TTD PNG
    const sigForm = new FormData();
    sigForm.append('kind', 'signature');
    sigForm.append('file', new File([VALID_RGBA_PNG], 'sig.png', { type: 'image/png' }));
    expect((await app.request('/api/sertifikat/signers/pengawas/asset', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin' },
      body: sigForm,
    }, envObj())).status).toBe(403);

    // Pengawas sets PIN -> P3 Manual issuance requires valid 6-digit Pengawas PIN
    const pinHash = await hashSignerPin('654321');
    db.sqlite.prepare(`
      INSERT INTO signer_profiles(role_type, user_id, nama_gelar, nip, pin_hash)
      VALUES ('pengawas', 2, 'Pengawas Pembina', '196803121992031005', ?)
    `).run(pinHash);

    // Missing PIN -> 403
    expect((await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Seminar PIN Guard',
        tanggal_mulai: '2026-10-15',
        alokasi_jp: 4,
        recipient_name: 'Guru Aktif A',
        recipient_nip: '198804042012012004',
      }),
    }, envObj())).status).toBe(403);

    // Valid PIN -> 201 AND auto-resolves user_id = 3 from recipient_nip!
    const okManual = await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Seminar PIN Guard',
        tanggal_mulai: '2026-10-15',
        alokasi_jp: 4,
        recipient_name: 'Guru Aktif A',
        recipient_nip: '198804042012012004',
        pin: '654321',
      }),
    }, envObj());
    expect(okManual.status).toBe(201);
    const manualRow: any = db.sqlite.prepare('SELECT user_id FROM sertifikat_manual ORDER BY id DESC LIMIT 1').get();
    expect(manualRow.user_id).toBe(3);
  });

  it('7. Verifies frontend Paket A static contracts (Reset Password URL, single window.logout, Garuda Pancasila UU 24/2009)', () => {
    const authTs = readFileSync('src/routes/auth.ts', 'utf8');
    expect(authTs).toContain('/reset-password?token=${encodeURIComponent(token)}');
    expect(authTs).not.toContain('/#/reset-password?token=');

    const authJs = readFileSync('public/static/js/pages/auth.js', 'utf8');
    expect(authJs).not.toMatch(/window\.logout\s*=/);

    const resetJs = readFileSync('public/static/js/pages/reset-password.js', 'utf8');
    expect(resetJs).toContain('value="${escapeHtml(token)}"');
    expect(resetJs).toContain('encodeURIComponent(token)');

    const puzzleSrc = readFileSync('public/static/js/pages/games/puzzle-race.js', 'utf8');
    // Sila 1 at center (50, 50), Sila 2 bottom-right (76, 74), Sila 3 top-right (76, 26), Sila 4 top-left (24, 26), Sila 5 bottom-left (24, 74)
    expect(puzzleSrc).toMatch(/id:\s*'bintang'[\s\S]*?x:\s*50,\s*y:\s*50/);
    expect(puzzleSrc).toMatch(/id:\s*'rantai'[\s\S]*?x:\s*76,\s*y:\s*74/);
    expect(puzzleSrc).toMatch(/id:\s*'beringin'[\s\S]*?x:\s*76,\s*y:\s*26/);
    expect(puzzleSrc).toMatch(/id:\s*'banteng'[\s\S]*?x:\s*24,\s*y:\s*26/);
    expect(puzzleSrc).toMatch(/id:\s*'padikapas'[\s\S]*?x:\s*24,\s*y:\s*74/);
    expect(puzzleSrc).not.toMatch(/targetClue:[^'\n]*\(Sila \d\)/);
  });

  it('8. Closes Magic Link Pengawas SoD bypass and validates PUT /signers/pengawas user_id role', async () => {
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp) VALUES (602, 'Bimtek Magic Link SoD', '2026-10-18', 4);
    `);

    // Admin CANNOT create Pengawas magic link when Pengawas has NOT set a 6-digit PIN
    const blockedLink = await app.request('/api/sertifikat/kegiatan/602/approval-link', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role_type: 'pengawas', expires_hours: 24 }),
    }, envObj());
    expect(blockedLink.status).toBe(403);

    // PUT /signers/pengawas rejects linking user_id of non-pengawas users (admin=1, teacher=3)
    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Pengawas Pembina', user_id: 1 }),
    }, envObj())).status).toBe(400);

    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Pengawas Pembina', user_id: 3 }),
    }, envObj())).status).toBe(400);

    // Linking an actual pengawas user (id=2) succeeds
    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Pengawas Pembina', user_id: 2 }),
    }, envObj())).status).toBe(200);

    // Admin cannot unlink an existing Pengawas user_id
    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Pengawas Pembina', user_id: null }),
    }, envObj())).status).toBe(403);

    // Once Pengawas sets a 6-digit PIN, Admin CAN create Pengawas magic link
    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama_gelar: 'Pengawas Pembina', pin: '654321' }),
    }, envObj())).status).toBe(200);

    const allowedLink = await app.request('/api/sertifikat/kegiatan/602/approval-link', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role_type: 'pengawas', expires_hours: 24 }),
    }, envObj());
    expect(allowedLink.status).toBe(200);
  });

  it('9. Enforces fail-closed SoD & dual PIN (Pengawas + Ketua KKG) on P3 Manual, Bulk & Program Seri, plus safe promptDialog UI contract', async () => {
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp) VALUES
        (611, 'Seri Sesi 1', '2026-08-01', 4),
        (612, 'Seri Sesi 2', '2026-09-01', 4);
      INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (611, 3, 'hadir'), (612, 3, 'hadir');
      INSERT INTO program_sertifikat(id, nama_program, tanggal_mulai, tanggal_selesai, min_attendance_pct)
        VALUES (610, 'Program Seri Fail-Closed', '2026-08-01', '2026-09-01', 75);
      INSERT INTO program_kegiatan_map(program_id, kegiatan_id, urutan) VALUES (610, 611, 1), (610, 612, 2);
    `);

    // Pengawas PIN is NOT set -> Admin MUST be rejected 403 (fail-closed) on Manual, Bulk, and Series
    const adminManualFail = await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Workshop Fail-Closed',
        tanggal_mulai: '2026-10-15',
        alokasi_jp: 4,
        recipient_name: 'Guru Aktif A',
      }),
    }, envObj());
    expect(adminManualFail.status).toBe(403);
    expect(((await adminManualFail.json()) as any).error.message).toContain('PIN Pengawas belum disetel');

    const adminBulkFail = await app.request('/api/sertifikat/bulk', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Bulk Fail-Closed',
        tanggal_mulai: '2026-10-15',
        alokasi_jp: 4,
        recipients: [{ recipient_name: 'Guru Aktif A' }],
      }),
    }, envObj());
    expect(adminBulkFail.status).toBe(403);

    const adminSeriesFail = await app.request('/api/sertifikat/programs/610/issue', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }, envObj());
    expect(adminSeriesFail.status).toBe(403);

    // Set BOTH Pengawas PIN and Ketua KKG PIN
    const pengawasPin = await hashSignerPin('654321');
    const ketuaPin = await hashSignerPin('112233');
    db.sqlite.prepare(`
      INSERT INTO signer_profiles(role_type, user_id, nama_gelar, nip, pin_hash) VALUES
        ('pengawas', 2, 'Pengawas Pembina', '196803121992031005', ?),
        ('ketua_kkg', 1, 'Ketua KKG', '197501012000011001', ?)
    `).run(pengawasPin, ketuaPin);

    // Admin with valid Pengawas PIN but missing Ketua PIN -> 403
    expect((await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Dual PIN Check',
        tanggal_mulai: '2026-10-15',
        alokasi_jp: 4,
        recipient_name: 'Guru Aktif A',
        pin: '654321',
      }),
    }, envObj())).status).toBe(403);

    // Admin with BOTH valid Pengawas PIN and Ketua PIN -> 201
    expect((await app.request('/api/sertifikat/manual', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul_kegiatan: 'Dual PIN Check',
        tanggal_mulai: '2026-10-15',
        alokasi_jp: 4,
        recipient_name: 'Guru Aktif A',
        pin: '654321',
        ketua_pin: '112233',
      }),
    }, envObj())).status).toBe(201);

    // Series issue with BOTH valid PINs -> 200
    expect((await app.request('/api/sertifikat/programs/610/issue', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '654321', ketua_pin: '112233' }),
    }, envObj())).status).toBe(200);

    // Frontend promptDialog contract check (object form, not positional strings)
    const p3Js = readFileSync('public/static/js/pages/sertifikat-p3.js', 'utf8');
    expect(p3Js).toMatch(/promptDialog\(\{\s*title:\s*'Verifikasi PIN Pengawas'/);
    expect(p3Js).toContain("label: 'PIN 6 Digit Pengawas'");
    expect(p3Js).toContain('res?.pin');
    expect(p3Js).not.toContain('kosongkan jika PIN belum disetel');
  });

  it('10. Prevents pending/cross-tenant account enumeration on /auth/login and rate-limits /verify-reset-token/:token', async () => {
    const validHash = await hashPassword('RahasiaKuat123');
    db.sqlite.prepare('UPDATE users SET password_hash = ? WHERE id IN (5, 6)').run(validHash);
    db.sqlite.prepare(`
      INSERT INTO users(id, nama, email, password_hash, role, is_approved, is_active, tenant_id)
      VALUES (7, 'Guru Tenant Lain', 'othertenant@test.id', ?, 'user', 1, 1, 'tenant-other-org')
    `).run(validHash);

    // Pending account with WRONG password -> uniform 401 (no 403 leak!)
    const pendingWrong = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pending@test.id', password: 'WrongPassword999' }),
    }, envObj());
    expect(pendingWrong.status).toBe(401);
    expect(((await pendingWrong.json()) as any).error.message).toBe('Email atau password salah');

    // Cross-tenant account with WRONG password -> uniform 401
    const tenantWrong = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'othertenant@test.id', password: 'WrongPassword999' }),
    }, envObj());
    expect(tenantWrong.status).toBe(401);

    // Inactive account with CORRECT password -> uniform 401
    const inactiveRight = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'inactive@test.id', password: 'RahasiaKuat123' }),
    }, envObj());
    expect(inactiveRight.status).toBe(401);

    // Pending account with CORRECT password -> 403 pending message
    const pendingRight = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pending@test.id', password: 'RahasiaKuat123' }),
    }, envObj());
    expect(pendingRight.status).toBe(403);

    // GET /verify-reset-token/:token enforces RATE_LIMITS.auth (max 10 reqs / 15 min)
    resetRateLimits();
    let lastStatus = 200;
    for (let i = 0; i < 12; i++) {
      const r = await app.request('/api/auth/verify-reset-token/tok-test-limit', {
        headers: { 'CF-Connecting-IP': '203.0.113.77' },
      }, envObj());
      lastStatus = r.status;
      if (lastStatus === 429) break;
    }
    expect(lastStatus).toBe(429);
  });

  it('11. Backup snapshot exports sertifikat_presensi without fallback plus forum_replies, program_kegiatan_map, and calendar_events', async () => {
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp) VALUES (620, 'Kegiatan Backup', '2026-10-20', 4);
      INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, status, recipient_role, issued_at)
        VALUES (620, 3, '421.2/099/KKG/X/2026', 'tok-bkp-620', 'terbit', 'PESERTA AKTIF', '2026-10-20T10:00:00Z');
      INSERT INTO forum_threads(id, judul, isi, kategori, user_id) VALUES (621, 'Thread Uji', 'Isi thread', 'umum', 3);
      INSERT INTO forum_replies(id, thread_id, user_id, isi) VALUES (622, 621, 4, 'Balasan uji');
      INSERT INTO program_sertifikat(id, nama_program, tanggal_mulai, tanggal_selesai) VALUES (623, 'Seri Backup', '2026-08-01', '2026-10-01');
      INSERT INTO program_kegiatan_map(program_id, kegiatan_id, urutan) VALUES (623, 620, 1);
      INSERT INTO calendar_events(id, title, start_date, end_date, created_by) VALUES (624, 'Agenda Backup', '2026-10-20', '2026-10-21', 1);
    `);

    const record = await createR2GovernanceSnapshot(db as any, r2, 1, 'schema-check');
    expect(record.skipped_tables).toEqual([]);
    expect(record.used_fallback_tables).not.toContain('sertifikat_presensi');

    const saved = r2.store.get(record.r2_key);
    const parsed = JSON.parse(new TextDecoder().decode(saved.bytes));
    expect(parsed.tables.sertifikat_presensi[0]).toMatchObject({
      nomor_sertifikat: '421.2/099/KKG/X/2026',
      recipient_role: 'PESERTA AKTIF',
      issued_at: '2026-10-20T10:00:00Z',
    });
    expect(parsed.tables.forum_replies).toHaveLength(1);
    expect(parsed.tables.program_kegiatan_map).toHaveLength(1);
    expect(parsed.tables.calendar_events).toHaveLength(1);
  });

  it('12. Stores uploaded materi files as private, blocks anonymous (401) & cross-tenant (403), and allows same-tenant teachers (200)', async () => {
    const fd = new FormData();
    fd.append('judul', 'Modul Privat Gugus');
    fd.append('file', new File([VALID_PDF_BYTES], 'modul-privat.pdf', { type: 'application/pdf' }));
    const upRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_gurua' },
      body: fd,
    }, envObj());
    expect(upRes.status).toBe(201);
    const upJson: any = await upRes.json();
    const fileUrl: string = upJson.data.file_url;
    expect(fileUrl).toMatch(/^\/api\/files\/managed\/files\//);

    const fileKey = fileUrl.replace('/api/files/', '');
    const ownRow: any = db.sqlite.prepare('SELECT visibility, tenant_id FROM file_ownership WHERE key = ?').get(fileKey);
    expect(ownRow.visibility).toBe('private');

    // Anonymous -> 401
    expect((await app.request(fileUrl, {}, envObj())).status).toBe(401);
    // Same-tenant colleague (not uploader) -> 200 with private, no-store
    const sameTenantRes = await app.request(fileUrl, { headers: { Cookie: 'session=sess_gurub' } }, envObj());
    expect(sameTenantRes.status).toBe(200);
    expect(sameTenantRes.headers.get('cache-control')).toBe('private, no-store');
    // Admin -> 200
    expect((await app.request(fileUrl, { headers: { Cookie: 'session=sess_admin' } }, envObj())).status).toBe(200);

    // Cross-tenant materi file (registered under another tenant) -> 403 for non-admin teacher in default tenant
    const otherTenantKey = 'managed/files/other-tenant-materi-001';
    await r2.put(otherTenantKey, VALID_PDF_BYTES, { httpMetadata: { contentType: 'application/pdf' } });
    db.sqlite.prepare(`
      INSERT INTO file_ownership(key, owner_id, tenant_id, visibility, content_type, size, filename)
      VALUES (?, 3, 'kkg-tenant-b', 'private', 'application/pdf', ?, 'other.pdf')
    `).run(otherTenantKey, VALID_PDF_BYTES.byteLength);
    db.sqlite.prepare(`
      INSERT INTO materi(judul, file_url, file_key, file_name, file_size, uploaded_by, tenant_id)
      VALUES ('Materi Organisasi Lain', ?, ?, 'other.pdf', ?, 3, 'kkg-tenant-b')
    `).run(`/api/files/${otherTenantKey}`, otherTenantKey, VALID_PDF_BYTES.byteLength);

    expect((await app.request(`/api/files/${otherTenantKey}`, { headers: { Cookie: 'session=sess_gurub' } }, envObj())).status).toBe(403);
  });

  it('13. Clamps notifications pagination, fixes multi-day calendar overlap + pengurus RBAC, hardens Surat RBAC/history/filename, escapes email HTML, and preserves NIK on partial PUT', async () => {
    // 13a. Notifications limit/offset clamp
    const insNotif = db.sqlite.prepare('INSERT INTO notifications(user_id, title, message, type, is_read) VALUES (3, ?, ?, ?, 0)');
    for (let i = 1; i <= 105; i++) insNotif.run(`Notif ${i}`, 'Body', 'info');
    const notifRes = await app.request('/api/notifications?limit=9999&offset=-25', {
      headers: { Cookie: 'session=sess_gurua' },
    }, envObj());
    expect(notifRes.status).toBe(200);
    const notifJson: any = await notifRes.json();
    expect(notifJson.data.notifications).toHaveLength(100);

    // 13b. Calendar multi-day cross-month overlap + ketua_kkg RBAC
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, is_approved, is_active, tenant_id)
      VALUES (9, 'Ketua Calendar', 'ketuacal@test.id', 'h', 'user', 'user', 'ketua_kkg', 1, 1, 'kkg-gugus-3-wanayasa');
      INSERT INTO sessions(id, user_id, expires_at) VALUES ('sess_ketua_cal', 9, datetime('now', '+1 day'));
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, created_by) VALUES (630, 'Kegiatan Sync', date('now', '+2 day'), 1);
    `);

    const createCrossMonth = await app.request('/api/calendar/events', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Diklat Lintas Bulan', start_date: '2026-09-28', end_date: '2026-10-03' }),
    }, envObj());
    expect(createCrossMonth.status).toBe(201);
    const eventId = ((await createCrossMonth.json()) as any).data.id;

    const octEvents: any = await (await app.request('/api/calendar/events?month=2026-10', {}, envObj())).json();
    expect(octEvents.data.some((e: any) => e.id === eventId)).toBe(true);
    const rangeEvents: any = await (await app.request('/api/calendar/events?start=2026-10-01&end=2026-10-15', {}, envObj())).json();
    expect(rangeEvents.data.some((e: any) => e.id === eventId)).toBe(true);
    const novEvents: any = await (await app.request('/api/calendar/events?month=2026-11', {}, envObj())).json();
    expect(novEvents.data.some((e: any) => e.id === eventId)).toBe(false);

    // Ketua KKG (canManageOfficialCalendar) can PUT, sync-kegiatan, and DELETE official events created by admin
    expect((await app.request(`/api/calendar/events/${eventId}`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_ketua_cal', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Diklat Lintas Bulan (Edited)' }),
    }, envObj())).status).toBe(200);
    expect((await app.request('/api/calendar/sync-kegiatan', {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua_cal' },
    }, envObj())).status).toBe(200);
    expect((await app.request(`/api/calendar/events/${eventId}`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_ketua_cal' },
    }, envObj())).status).toBe(200);

    // 13c. Surat RBAC before AI admission, history all + lampiran via Bearer, and Surat_Tugas_ filename
    expect((await app.request('/api/surat/generate', {
      method: 'POST',
      headers: { Cookie: 'session=sess_gurua', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }, envObj())).status).toBe(403);
    expect((await app.request('/api/surat/generate-sppd', {
      method: 'POST',
      headers: { Cookie: 'session=sess_gurua', 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }, envObj())).status).toBe(403);

    db.sqlite.exec(`
      INSERT INTO surat_undangan(id, user_id, nomor_surat, lampiran, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, tempat_kegiatan, agenda, isi_surat)
      VALUES (640, 1, '007/KKG-G3/ST/10/2026', '1 lembar', 'Surat Tugas Bimtek', '2026-10-22', '08.00 WIB', 'Disdik', 'Penugasan', 'Menugaskan guru.');
    `);
    const histRes = await app.request('/api/surat/history', {
      headers: { Authorization: 'Bearer sess_ketua_cal' },
    }, envObj());
    expect(histRes.status).toBe(200);
    const histJson: any = await histRes.json();
    expect(histJson.data.items.some((s: any) => s.id === 640 && s.lampiran === '1 lembar')).toBe(true);

    const dlTugas = await app.request('/api/surat/640/download', {
      headers: { Authorization: 'Bearer sess_ketua_cal' },
    }, envObj());
    expect(dlTugas.status).toBe(200);
    expect(dlTugas.headers.get('content-disposition')).toContain('filename="Surat_Tugas_');

    // 13d. Email HTML escaping
    const resetTpl = getPasswordResetEmailTemplate('https://kkg.test/reset?t=1', '<img src=x onerror=alert(1)>');
    expect(resetTpl.html).not.toContain('<img src=x onerror=alert(1)>');
    expect(resetTpl.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    const welcomeTpl = getWelcomeEmailTemplate('<b>Admin</b>', 'https://kkg.test/login');
    expect(welcomeTpl.html).not.toContain('<b>Admin</b>');
    expect(welcomeTpl.html).toContain('&lt;b&gt;Admin&lt;/b&gt;');

    // 13e. Partial JSON PUT on /api/profile & /api/guru/profile preserves existing NIK when omitted
    db.sqlite.prepare("UPDATE users SET nik = '3214019999880001' WHERE id = 3").run();
    const partialProfile = await app.request('/api/profile', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_gurua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama: 'Guru Aktif A Revisi' }),
    }, envObj());
    expect(partialProfile.status).toBe(200);
    expect((db.sqlite.prepare('SELECT nik FROM users WHERE id = 3').get() as any).nik).toBe('3214019999880001');

    const partialGuru = await app.request('/api/guru/profile', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_gurua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama: 'Guru Aktif A Revisi 2' }),
    }, envObj());
    expect(partialGuru.status).toBe(200);
    expect((db.sqlite.prepare('SELECT nik FROM users WHERE id = 3').get() as any).nik).toBe('3214019999880001');
  });
});
