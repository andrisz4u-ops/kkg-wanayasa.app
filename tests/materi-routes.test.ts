// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import materiRoutes from '../src/routes/materi';
import { migratedDatabase } from './helpers/migrated-db';

describe('Materi Routes Integration (/api/materi)', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;

  const envObj = () => ({ DB: db as any });

  beforeEach(() => {
    db = migratedDatabase();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active) VALUES
        (101, 'Super Admin', 'sa@test.local', 'h', 'admin', 'admin', 'super_admin', 'SDN 1 Wanayasa', 1, 1),
        (102, 'Guru Pemilik', 'owner@test.local', 'h', 'user', 'user', 'user', 'SDN 2 Wanayasa', 1, 1),
        (103, 'Guru Lain', 'other@test.local', 'h', 'user', 'user', 'user', 'SDN 3 Wanayasa', 1, 1);

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_sa', 101, datetime('now', '+1 day')),
        ('sess_owner', 102, datetime('now', '+1 day')),
        ('sess_other', 103, datetime('now', '+1 day'));
    `);

    app = new Hono();
    app.route('/api/materi', materiRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('rejects unauthenticated read and write requests with 401', async () => {
    const getListRes = await app.request('/api/materi', {}, envObj());
    expect(getListRes.status).toBe(401);

    const getDetailRes = await app.request('/api/materi/1', {}, envObj());
    expect(getDetailRes.status).toBe(401);

    const fd = new FormData();
    fd.append('judul', 'RPP Tanpa Login');
    const postRes = await app.request('/api/materi', { method: 'POST', body: fd }, envObj());
    expect(postRes.status).toBe(401);

    const putRes = await app.request('/api/materi/1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Edit' }),
    }, envObj());
    expect(putRes.status).toBe(401);

    const delRes = await app.request('/api/materi/1', { method: 'DELETE' }, envObj());
    expect(delRes.status).toBe(401);
  });

  it('blocks malicious HTML/SVG uploads and javascript: URLs (Stored XSS guard)', async () => {
    const htmlFd = new FormData();
    htmlFd.append('judul', 'Malicious HTML');
    htmlFd.append('file', new File(['<html><script>alert(1)</script></html>'], 'evil.html', { type: 'text/html' }));
    const htmlRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_owner' },
      body: htmlFd,
    }, envObj());
    expect(htmlRes.status).toBe(400);

    const svgFd = new FormData();
    svgFd.append('judul', 'Malicious SVG');
    svgFd.append('file', new File(['<svg onload="alert(1)"></svg>'], 'evil.svg', { type: 'image/svg+xml' }));
    const svgRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_owner' },
      body: svgFd,
    }, envObj());
    expect(svgRes.status).toBe(400);

    const jsUrlFd = new FormData();
    jsUrlFd.append('judul', 'JS Scheme Link');
    jsUrlFd.append('file_url', 'javascript:alert(1)');
    const jsUrlRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_owner' },
      body: jsUrlFd,
    }, envObj());
    expect(jsUrlRes.status).toBe(400);
  });

  it('creates materi with external URL, broadcasts notifications, filters list, and tracks downloads', async () => {
    const fd = new FormData();
    fd.append('judul', 'Modul Pecahan Kelas 5');
    fd.append('deskripsi', 'Materi lengkap operasi pecahan SD');
    fd.append('kategori', 'Matematika');
    fd.append('jenjang', 'Kelas 5');
    fd.append('jenis', 'Modul');
    fd.append('file_url', 'https://drive.google.com/file/d/example');

    const createRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_owner' },
      body: fd,
    }, envObj());
    expect(createRes.status).toBe(201);
    const created: any = await createRes.json();
    const materiId = created.data.id;
    expect(materiId).toBeGreaterThan(0);

    // Other users should receive notification (not the uploader)
    const notifOther = db.sqlite.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = 103').get() as any;
    const notifOwner = db.sqlite.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = 102').get() as any;
    expect(notifOther.c).toBe(1);
    expect(notifOwner.c).toBe(0);

    // Filter + search (authenticated)
    const listRes = await app.request('/api/materi?jenis=Modul&jenjang=Kelas%205&search=Pecahan', {
      headers: { Cookie: 'session=sess_other' },
    }, envObj());
    expect(listRes.status).toBe(200);
    const listJson: any = await listRes.json();
    expect(listJson.data).toHaveLength(1);
    expect(listJson.data[0].uploader_name).toBe('Guru Pemilik');

    // Download count increment (authenticated)
    const dlRes = await app.request(`/api/materi/${materiId}/download`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_other' },
    }, envObj());
    expect(dlRes.status).toBe(200);
    const detailRes = await app.request(`/api/materi/${materiId}`, {
      headers: { Cookie: 'session=sess_other' },
    }, envObj());
    const detailJson: any = await detailRes.json();
    expect(detailJson.data.download_count).toBe(1);
  });

  it('enforces ownership on PUT/DELETE and grants super_admin management access', async () => {
    const fd = new FormData();
    fd.append('judul', 'RPP Ekosistem');
    fd.append('jenjang', 'Kelas 5');
    fd.append('jenis', 'RPP');
    const createRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_owner' },
      body: fd,
    }, envObj());
    const materiId = ((await createRes.json()) as any).data.id;

    // Non-owner cannot edit or delete
    const otherEdit = await app.request(`/api/materi/${materiId}`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_other', 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Dibajak' }),
    }, envObj());
    expect(otherEdit.status).toBe(403);

    const otherDel = await app.request(`/api/materi/${materiId}`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_other' },
    }, envObj());
    expect(otherDel.status).toBe(403);

    // Owner can edit
    const ownerEdit = await app.request(`/api/materi/${materiId}`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'RPP Ekosistem Revisi', jenjang: 'Kelas 5', jenis: 'RPP' }),
    }, envObj());
    expect(ownerEdit.status).toBe(200);

    // super_admin can edit and delete (verifies isAdminRole fix)
    const saEdit = await app.request(`/api/materi/${materiId}`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_sa', 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'RPP Ekosistem Final', jenjang: 'Kelas 5', jenis: 'RPP' }),
    }, envObj());
    expect(saEdit.status).toBe(200);

    const saDel = await app.request(`/api/materi/${materiId}`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_sa' },
    }, envObj());
    expect(saDel.status).toBe(200);

    const afterDel = await app.request(`/api/materi/${materiId}`, {
      headers: { Cookie: 'session=sess_sa' },
    }, envObj());
    expect(afterDel.status).toBe(404);
  });

  it('handles review create, upsert update, stats aggregation, and delete', async () => {
    const fd = new FormData();
    fd.append('judul', 'Soal IPAS');
    const createRes = await app.request('/api/materi', {
      method: 'POST',
      headers: { Cookie: 'session=sess_owner' },
      body: fd,
    }, envObj());
    const materiId = ((await createRes.json()) as any).data.id;

    // Invalid rating
    const badRating = await app.request(`/api/materi/${materiId}/reviews`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_other', 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 6, komentar: 'Terlalu tinggi' }),
    }, envObj());
    expect(badRating.status).toBe(400);

    // Create review
    const addRev = await app.request(`/api/materi/${materiId}/reviews`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_other', 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 4, komentar: 'Bagus' }),
    }, envObj());
    expect(addRev.status).toBe(201);

    // Update existing review (upsert)
    const updRev = await app.request(`/api/materi/${materiId}/reviews`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_other', 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 5, komentar: 'Sangat bagus' }),
    }, envObj());
    expect(updRev.status).toBe(200);

    const revList: any = await (await app.request(`/api/materi/${materiId}/reviews`, {
      headers: { Cookie: 'session=sess_other' },
    }, envObj())).json();
    expect(revList.data.stats.totalReviews).toBe(1);
    expect(revList.data.stats.avgRating).toBe(5);
    expect(revList.data.stats.distribution[5]).toBe(1);

    const myRev: any = await (await app.request(`/api/materi/${materiId}/my-review`, {
      headers: { Cookie: 'session=sess_other' },
    }, envObj())).json();
    expect(myRev.data.komentar).toBe('Sangat bagus');

    const delRev = await app.request(`/api/materi/${materiId}/reviews`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_other' },
    }, envObj());
    expect(delRev.status).toBe(200);

    const revAfter: any = await (await app.request(`/api/materi/${materiId}/reviews`, {
      headers: { Cookie: 'session=sess_other' },
    }, envObj())).json();
    expect(revAfter.data.stats.totalReviews).toBe(0);
  });
});
