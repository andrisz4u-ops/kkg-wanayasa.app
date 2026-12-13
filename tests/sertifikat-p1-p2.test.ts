// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Hono } from 'hono';
import sertifikatRoutes from '../src/routes/sertifikat';
import absensiRoutes from '../src/routes/absensi';
import adminRoutes from '../src/routes/admin';
import {
  canonicalJson,
  hasPngAlphaChannel,
  hashSignerPin,
  signCertificatePayload,
  verifyCertificateSignature,
  verifySignerPin,
} from '../src/lib/certificate-crypto';
import { issueForActivity } from '../src/lib/certificate-issuance';
import { resetRateLimits } from '../src/lib/ratelimit';
import { migratedDatabase } from './helpers/migrated-db';

// Minimal valid 1x1 RGBA PNG (colorType 6 -> alpha channel present)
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

// Minimal valid 1x1 RGB PNG (colorType 2 -> NO alpha channel, opaque)
const OPAQUE_RGB_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function makeMemoryR2() {
  const store = new Map<string, { body: Uint8Array; httpMetadata?: any }>();
  return {
    store,
    async put(key: string, value: ArrayBuffer | Uint8Array | string, opts?: any) {
      const body = value instanceof Uint8Array
        ? new Uint8Array(value)
        : value instanceof ArrayBuffer
          ? new Uint8Array(value)
          : new TextEncoder().encode(String(value));
      store.set(key, { body, httpMetadata: opts?.httpMetadata });
      return { key, size: body.byteLength };
    },
    async get(key: string) {
      const item = store.get(key);
      if (!item) return null;
      return {
        key,
        size: item.body.byteLength,
        httpMetadata: item.httpMetadata,
        async arrayBuffer() {
          return item.body.buffer.slice(item.body.byteOffset, item.body.byteOffset + item.body.byteLength);
        },
      };
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
}

const SIGNING_SECRET = 'test-p1-p2-cert-signing-secret-32chars';

describe('Sertifikat Paket P1 & P2 — Extended Roles, TTD/Stempel R2, Magic Link WA, PIN, Snapshot & Batch', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let r2: ReturnType<typeof makeMemoryR2>;
  let app: Hono<any>;

  const envObj = () => ({
    DB: db as any,
    STORAGE: r2 as any,
    CERT_SIGNING_SECRET: SIGNING_SECRET,
    ENCRYPTION_KEY: 'test-encryption-key-for-p1-p2-suite',
    ENVIRONMENT: 'production',
  });

  beforeEach(() => {
    resetRateLimits();
    db = migratedDatabase();
    r2 = makeMemoryR2();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, nip, sekolah, is_approved, is_active) VALUES
        (801, 'Admin Utama', 'admin801@test.local', 'hash', 'admin', 'admin', 'admin', '197501012000011001', 'SDN 1 Wanayasa', 1, 1),
        (802, 'Ketua KKG Resmi, M.Pd', 'ketua802@test.local', 'hash', 'user', 'user', 'ketua_kkg', '197905152005011002', 'SDN 2 Nangerang', 1, 1),
        (803, 'Pengawas Bina, M.M.Pd', 'pengawas803@test.local', 'hash', 'user', 'user', 'pengawas', '196803121992031005', 'Disdik Purwakarta', 1, 1),
        (804, 'Guru Peserta, S.Pd', 'guru804@test.local', 'hash', 'user', 'user', 'user', '198804042012011004', 'SDN 1 Sukadami', 1, 1),
        (805, 'Guru Lain, S.Pd', 'guru805@test.local', 'hash', 'user', 'user', 'user', '198905052013011005', 'SDN 3 Wanayasa', 1, 1);

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_admin', 801, datetime('now', '+1 day')),
        ('sess_ketua', 802, datetime('now', '+1 day')),
        ('sess_pengawas', 803, datetime('now', '+1 day')),
        ('sess_guru', 804, datetime('now', '+1 day')),
        ('sess_other', 805, datetime('now', '+1 day'));
    `);

    app = new Hono();
    app.route('/api/sertifikat', sertifikatRoutes);
    app.route('/api/absensi', absensiRoutes);
    app.route('/api/admin', adminRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('crypto primitives: PNG alpha detection, PBKDF2 6-digit PIN, canonical HMAC-SHA256 & tamper detection', async () => {
    expect(hasPngAlphaChannel(VALID_RGBA_PNG)).toBe(true);
    expect(hasPngAlphaChannel(OPAQUE_RGB_PNG)).toBe(false);
    expect(hasPngAlphaChannel(new Uint8Array([1, 2, 3, 4]))).toBe(false);

    const pinHash = await hashSignerPin('246810');
    expect(await verifySignerPin('246810', pinHash)).toBe(true);
    expect(await verifySignerPin('111111', pinHash)).toBe(false);

    const a = canonicalJson({ b: 2, a: { y: 1, x: 0 } });
    const b = canonicalJson({ a: { x: 0, y: 1 }, b: 2 });
    expect(a).toBe(b);

    const signed = await signCertificatePayload({ nomor: '421.2/001/KKG/X/2026', nama: 'Guru A' }, SIGNING_SECRET);
    expect(await verifyCertificateSignature(signed.snapshotJson, signed.payloadSha256, signed.digitalSig, SIGNING_SECRET)).toBe(true);
    expect(await verifyCertificateSignature(signed.snapshotJson.replace('Guru A', 'Guru B'), signed.payloadSha256, signed.digitalSig, SIGNING_SECRET)).toBe(false);
  });

  it('supports creating & updating ketua_kkg and pengawas users via Admin API without violating SQLite CHECK constraints', async () => {
    const createPengawas = await app.request('/api/admin/users', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama: 'Pengawas Baru, M.Pd',
        email: 'pengawas.baru@test.local',
        password: 'Password123',
        role: 'pengawas',
        nip: '197001011995011001',
      }),
    }, envObj());
    expect(createPengawas.status).toBe(201);

    const listPengawas = await app.request('/api/admin/users?role=pengawas', {
      headers: { Cookie: 'session=sess_admin' },
    }, envObj());
    expect(listPengawas.status).toBe(200);
    const listJson: any = await listPengawas.json();
    expect(listJson.data.users.some((u: any) => u.email === 'pengawas.baru@test.local' && u.role_label === 'pengawas')).toBe(true);

    const promoteKetua = await app.request('/api/admin/users/805/role', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'ketua_kkg' }),
    }, envObj());
    expect(promoteKetua.status).toBe(200);
    const row805: any = db.sqlite.prepare('SELECT role, role_label, role_extended FROM users WHERE id = 805').get();
    expect(row805.role_extended).toBe('ketua_kkg');
  });

  it('manages private R2 TTD/stempel assets (rejecting opaque PNGs), 6-digit PINs, Magic Approval Link WA, immutable snapshot, HMAC verify, and revoke', async () => {
    // 1. Configure Ketua KKG & Pengawas profiles + 6-digit PINs
    expect((await app.request('/api/sertifikat/signers/ketua_kkg', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_gelar: 'Drs. Ketua KKG, M.Pd',
        nip: '197905152005011002',
        jabatan: 'Ketua KKG Gugus 3',
        pin: '123456',
      }),
    }, envObj())).status).toBe(200);

    expect((await app.request('/api/sertifikat/signers/pengawas', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_gelar: 'Hj. Pengawas Bina, M.M.Pd',
        nip: '196803121992031005',
        instansi: 'Pengawas SD Pembina Kec. Wanayasa',
        pin: '654321',
      }),
    }, envObj())).status).toBe(200);

    // 2. Reject opaque RGB PNG signature; accept transparent RGBA PNG into private/signatures/
    const badForm = new FormData();
    badForm.append('kind', 'signature');
    badForm.append('file', new File([OPAQUE_RGB_PNG], 'opaque.png', { type: 'image/png' }));
    const badUpload = await app.request('/api/sertifikat/signers/ketua_kkg/asset', {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua' },
      body: badForm,
    }, envObj());
    expect(badUpload.status).toBe(400);

    const goodSigForm = new FormData();
    goodSigForm.append('kind', 'signature');
    goodSigForm.append('file', new File([VALID_RGBA_PNG], 'ttd-ketua.png', { type: 'image/png' }));
    expect((await app.request('/api/sertifikat/signers/ketua_kkg/asset', {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua' },
      body: goodSigForm,
    }, envObj())).status).toBe(200);

    const goodStampForm = new FormData();
    goodStampForm.append('kind', 'stamp');
    goodStampForm.append('file', new File([VALID_RGBA_PNG], 'stempel-kkg.png', { type: 'image/png' }));
    expect((await app.request('/api/sertifikat/signers/ketua_kkg/asset', {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua' },
      body: goodStampForm,
    }, envObj())).status).toBe(200);

    expect(Array.from(r2.store.keys()).every((k) => k.startsWith('private/signatures/'))).toBe(true);

    // 3. Create kegiatan with custom materi_struktur & cert_theme (sum JP mismatch rejected with 400)
    const badKegiatan = await app.request('/api/absensi/kegiatan', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_kegiatan: 'Bimtek Deep Learning',
        tanggal: '2026-11-10',
        alokasi_jp: 4,
        materi_struktur: [{ materi: 'Sesi 1', jp: 2 }],
      }),
    }, envObj());
    expect(badKegiatan.status).toBe(400);

    const okKegiatan = await app.request('/api/absensi/kegiatan', {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_kegiatan: 'Bimtek Deep Learning SD',
        jenis_kegiatan: 'Bimbingan Teknis (Bimtek)',
        tanggal: '2026-11-10',
        tempat: 'SDN 1 Wanayasa',
        alokasi_jp: 4,
        cert_theme: 'merdeka_teal',
        materi_struktur: [
          { materi: 'Kerangka Deep Learning', narasumber: 'Pengawas Bina', jp: 2 },
          { materi: 'Praktik Modul Ajar', narasumber: 'Ketua KKG', jp: 2 },
        ],
      }),
    }, envObj());
    expect(okKegiatan.status).toBe(201);
    const kegId = ((await okKegiatan.json()) as any).data.id;

    // Update unlocked kegiatan via PUT
    const editRes = await app.request(`/api/absensi/kegiatan/${kegId}`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nama_kegiatan: 'Bimtek Deep Learning SD (Final)',
        tanggal: '2026-11-10',
        alokasi_jp: 4,
        cert_theme: 'merdeka_teal',
        materi_struktur: [
          { materi: 'Kerangka Deep Learning', narasumber: 'Pengawas Bina', jp: 2 },
          { materi: 'Praktik Modul Ajar', narasumber: 'Ketua KKG', jp: 2 },
        ],
      }),
    }, envObj());
    expect(editRes.status).toBe(200);

    // 4. Guru attends & submits reflection
    db.sqlite.prepare(`INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (?, 804, 'hadir')`).run(kegId);
    expect((await app.request('/api/sertifikat/refleksi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_guru', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kegiatan_id: kegId,
        refleksi_konsep: 'Konsep bermakna',
        refleksi_tantangan: 'Tantangan nyata',
        refleksi_rencana_aksi: 'Aksi nyata kelas 5',
      }),
    }, envObj())).status).toBe(200);

    // 5. Submit for approval -> Ketua KKG signs (wrong PIN rejected 403, right PIN succeeds)
    expect((await app.request(`/api/sertifikat/kegiatan/${kegId}/submit-approval`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_admin' },
    }, envObj())).status).toBe(200);

    expect((await app.request(`/api/sertifikat/kegiatan/${kegId}/sign-ketua`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Drs. Ketua KKG, M.Pd', ttd_nip: '197905152005011002', pin: '000000' }),
    }, envObj())).status).toBe(403);

    expect((await app.request(`/api/sertifikat/kegiatan/${kegId}/sign-ketua`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttd_nama: 'Drs. Ketua KKG, M.Pd', ttd_nip: '197905152005011002', pin: '123456' }),
    }, envObj())).status).toBe(200);

    // 6. Generate Magic Approval Link WA for Pengawas & approve WITHOUT session cookie
    const linkRes = await app.request(`/api/sertifikat/kegiatan/${kegId}/approval-link`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_ketua', 'Content-Type': 'application/json' },
      body: JSON.stringify({ role_type: 'pengawas', expires_hours: 72 }),
    }, envObj());
    expect(linkRes.status).toBe(200);
    const linkJson: any = await linkRes.json();
    expect(linkJson.data.approval_url).toContain('/pengesahan-sertifikat?token=');
    const magicToken = new URL(linkJson.data.approval_url).searchParams.get('token')!;

    const previewMagic = await app.request(`/api/sertifikat/approve/${magicToken}`, {}, envObj());
    expect(previewMagic.status).toBe(200);
    const previewJson: any = await previewMagic.json();
    expect(previewJson.data.requires_pin).toBe(true);
    expect(previewJson.data.hadir_count).toBe(1);

    // Wrong PIN -> 403
    expect((await app.request(`/api/sertifikat/approve/${magicToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve', pin: '999999' }),
    }, envObj())).status).toBe(403);

    // Right PIN -> 200 & issues certificate!
    const approveMagic = await app.request(`/api/sertifikat/approve/${magicToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve', pin: '654321' }),
    }, envObj());
    expect(approveMagic.status).toBe(200);
    expect(((await approveMagic.json()) as any).data.sertifikat_issued).toBe(1);

    // Reusing single-use magic token -> rejected
    const replayMagic = await app.request(`/api/sertifikat/approve/${magicToken}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'approve', pin: '654321' }),
    }, envObj());
    expect(replayMagic.status).toBeGreaterThanOrEqual(400);

    // 7. Mutate user profile AFTER issuance -> immutable snapshot preserves original name & HMAC-SHA256 remains valid!
    const certRow: any = db.sqlite.prepare('SELECT id, token_hash, nomor_sertifikat, snapshot_json, payload_sha256, digital_sig FROM sertifikat_presensi WHERE kegiatan_id = ? AND user_id = 804').get(kegId);
    expect(certRow.snapshot_json).toBeTruthy();
    expect(certRow.payload_sha256).toHaveLength(64);
    expect(certRow.digital_sig).toHaveLength(64);

    db.sqlite.prepare(`UPDATE users SET nama = 'Nama Diubah Belakangan' WHERE id = 804`).run();

    const detailRes = await app.request(`/api/sertifikat/detail/${certRow.token_hash}`, {
      headers: { Cookie: 'session=sess_guru' },
    }, envObj());
    expect(detailRes.status).toBe(200);
    const detailJson: any = await detailRes.json();
    expect(detailJson.data.nama_guru).toBe('Guru Peserta, S.Pd'); // frozen snapshot!
    expect(detailJson.data.crypto_verified).toBe(true);
    expect(detailJson.data.cert_theme).toBe('merdeka_teal');
    expect(detailJson.data.assets.ketua_ttd).toContain(`/api/sertifikat/asset/${certRow.token_hash}/ketua_ttd`);
    expect(detailJson.data.assets.ketua_stamp).toContain(`/api/sertifikat/asset/${certRow.token_hash}/ketua_stamp`);

    // Private R2 asset proxy: unauth -> 401, other teacher -> 403, owner -> 200 image/png
    expect((await app.request(`/api/sertifikat/asset/${certRow.token_hash}/ketua_ttd`, {}, envObj())).status).toBe(401);
    expect((await app.request(`/api/sertifikat/asset/${certRow.token_hash}/ketua_ttd`, { headers: { Cookie: 'session=sess_other' } }, envObj())).status).toBe(403);
    const assetOwner = await app.request(`/api/sertifikat/asset/${certRow.token_hash}/ketua_ttd`, { headers: { Cookie: 'session=sess_guru' } }, envObj());
    expect(assetOwner.status).toBe(200);
    expect(assetOwner.headers.get('content-type')).toBe('image/png');

    // Public verification reports crypto_verified = true & frozen name
    const verifyRes = await app.request(`/api/sertifikat/verify?q=${encodeURIComponent(certRow.nomor_sertifikat)}`, {}, envObj());
    const verifyJson: any = await verifyRes.json();
    expect(verifyJson.data.valid).toBe(true);
    expect(verifyJson.data.crypto_verified).toBe(true);
    expect(verifyJson.data.sertifikat.nama_peserta).toBe('Guru Peserta, S.Pd');

    // 8. Revoke certificate -> public verify explicitly shows revoked + reason
    const revokeRes = await app.request(`/api/sertifikat/${certRow.id}/revoke`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_pengawas', 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Kesalahan data peserta pada daftar hadir' }),
    }, envObj());
    expect(revokeRes.status).toBe(200);

    const verifyRevoked = await app.request(`/api/sertifikat/verify?q=${encodeURIComponent(certRow.nomor_sertifikat)}`, {}, envObj());
    const verifyRevJson: any = await verifyRevoked.json();
    expect(verifyRevJson.data.valid).toBe(false);
    expect(verifyRevJson.data.status).toBe('revoked');
    expect(verifyRevJson.data.revoked_reason).toContain('Kesalahan data peserta');
  });

  it('batch issuance scales to 60 teachers in <= 4 D1 batch calls and resets certificate numbers per calendar year', async () => {
    db.sqlite.exec(`
      INSERT INTO kegiatan(id, nama_kegiatan, tanggal, alokasi_jp, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at) VALUES
        (901, 'Kegiatan 2026', '2026-12-01', 4, 'Ketua', '2026-12-01', 'Pengawas', '2026-12-01'),
        (902, 'Kegiatan 2027', '2027-01-15', 4, 'Ketua', '2027-01-15', 'Pengawas', '2027-01-15');
    `);

    const insUser = db.sqlite.prepare(`INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active) VALUES (?, ?, ?, 'h', 'user', 'user', 'user', 'SDN Uji', 1, 1)`);
    const insAbs = db.sqlite.prepare(`INSERT INTO absensi(kegiatan_id, user_id, status) VALUES (?, ?, 'hadir')`);
    const insDraft = db.sqlite.prepare(`INSERT INTO sertifikat_presensi(kegiatan_id, user_id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status) VALUES (?, ?, ?, ?, 'K', 'T', 'R', 'draft')`);

    for (let i = 1; i <= 60; i++) {
      const uid = 1000 + i;
      insUser.run(uid, `Guru ${i}`, `g${uid}@test.local`);
      insAbs.run(901, uid);
      insDraft.run(901, uid, `DRAFT-2026-${i}`, `tok-2026-${i}`);
    }
    insAbs.run(902, 1001);
    insDraft.run(902, 1001, 'DRAFT-2027-1', 'tok-2027-1');

    let batchCalls = 0;
    const countingDb = new Proxy(db as any, {
      get(target, prop) {
        if (prop === 'batch') {
          return (...args: any[]) => {
            batchCalls++;
            return target.batch(...args);
          };
        }
        const val = target[prop];
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

    const issued2026 = await issueForActivity(countingDb, 901, envObj());
    expect(issued2026).toBe(60);
    expect(batchCalls).toBeLessThanOrEqual(4); // 60 teachers in chunks of 25 -> 3 batches!

    const issued2027 = await issueForActivity(db as any, 902, envObj());
    expect(issued2027).toBe(1);
    const cert2027: any = db.sqlite.prepare(`SELECT nomor_sertifikat FROM sertifikat_presensi WHERE kegiatan_id = 902 AND user_id = 1001`).get();
    expect(cert2027.nomor_sertifikat).toMatch(/^421\.2\/001\/.+\/I\/2027$/);
  });

  it('verifies P1+P2 frontend contracts across layout.ts, sertifikat.js, absensi.js, admin.js, users.js, settings.js', () => {
    const layoutSrc = readFileSync('src/templates/layout.ts', 'utf8');
    expect(layoutSrc).toContain('Playfair+Display');
    expect(layoutSrc).toContain('Cinzel');

    const sertSrc = readFileSync('public/static/js/pages/sertifikat.js', 'utf8');
    expect(sertSrc).toContain('renderPengesahanSertifikat');
    expect(sertSrc).toContain('ResizeObserver');
    expect(sertSrc).toContain('merdeka_teal');
    expect(sertSrc).toContain('modern_charcoal');
    expect(sertSrc).toContain('mix-blend-mode: multiply');

    const settingsSrc = readFileSync('public/static/js/pages/admin-modules/settings.js', 'utf8');
    expect(settingsSrc).toContain('loadCertSignerProfiles');
    expect(settingsSrc).toContain('initSignaturePad');
    expect(settingsSrc).toContain('uploadProcessedSignatureFile');
    expect(settingsSrc).not.toMatch(/if\s*\(\s*!\s*confirm\s*\(/);

    const adminSrc = readFileSync('public/static/js/pages/admin.js', 'utf8');
    expect(adminSrc).toContain('ketua_kkg');
    expect(adminSrc).toContain('pengawas');
    expect(adminSrc).toContain('profil-kode_surat_kkg');
  });
});
