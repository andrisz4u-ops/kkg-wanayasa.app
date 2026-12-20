// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import forumRoutes from '../src/routes/forum';
import { migratedDatabase } from './helpers/migrated-db';

describe('Forum Routes Integration (/api/forum)', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;

  const envObj = () => ({ DB: db as any });

  beforeEach(() => {
    db = migratedDatabase();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, role_label, role_extended, sekolah, is_approved, is_active) VALUES
        (201, 'Super Admin', 'sa201@test.local', 'h', 'admin', 'admin', 'super_admin', 'SDN 1 Wanayasa', 1, 1),
        (202, 'Guru Penulis', 'author202@test.local', 'h', 'user', 'user', 'user', 'SDN 2 Wanayasa', 1, 1),
        (203, 'Guru Penanggap', 'replier203@test.local', 'h', 'user', 'user', 'user', 'SDN 3 Wanayasa', 1, 1);

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_sa', 201, datetime('now', '+1 day')),
        ('sess_author', 202, datetime('now', '+1 day')),
        ('sess_replier', 203, datetime('now', '+1 day'));
    `);

    app = new Hono();
    app.route('/api/forum', forumRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('requires authentication on thread reads, creation, reply, delete, and admin role on pin', async () => {
    const listAnon = await app.request('/api/forum/threads', {}, envObj());
    expect(listAnon.status).toBe(401);

    const detailAnon = await app.request('/api/forum/threads/1', {}, envObj());
    expect(detailAnon.status).toBe(401);

    const createRes = await app.request('/api/forum/threads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Anon', isi: 'Test' }),
    }, envObj());
    expect(createRes.status).toBe(401);

    const replyRes = await app.request('/api/forum/threads/1/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isi: 'Halo' }),
    }, envObj());
    expect(replyRes.status).toBe(401);

    const pinRes = await app.request('/api/forum/threads/1/pin', { method: 'PUT' }, envObj());
    expect(pinRes.status).toBe(403);
  });

  it('creates threads, falls back unknown category to umum, replies with notification, and fetches detail', async () => {
    const createRes = await app.request('/api/forum/threads', {
      method: 'POST',
      headers: { Cookie: 'session=sess_author', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judul: 'Strategi Numerasi Kelas 4',
        isi: 'Bagaimana cara membuat media pecahan konkret?',
        kategori: 'kategori-tidak-dikenal',
      }),
    }, envObj());
    expect(createRes.status).toBe(201);
    const created: any = await createRes.json();
    expect(created.data.kategori).toBe('umum');
    const threadId = created.data.id;

    // Empty reply rejected
    const badReply = await app.request(`/api/forum/threads/${threadId}/reply`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_replier', 'Content-Type': 'application/json' },
      body: JSON.stringify({ isi: '   ' }),
    }, envObj());
    expect(badReply.status).toBe(400);

    // Other teacher replies -> notifies thread author
    const replyRes = await app.request(`/api/forum/threads/${threadId}/reply`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_replier', 'Content-Type': 'application/json' },
      body: JSON.stringify({ isi: 'Bisa pakai kertas lipat warna-warni!' }),
    }, envObj());
    expect(replyRes.status).toBe(201);

    // Author self-reply -> must NOT create another self-notification
    const selfReply = await app.request(`/api/forum/threads/${threadId}/reply`, {
      method: 'POST',
      headers: { Cookie: 'session=sess_author', 'Content-Type': 'application/json' },
      body: JSON.stringify({ isi: 'Terima kasih sarannya!' }),
    }, envObj());
    expect(selfReply.status).toBe(201);

    const notifCount = db.sqlite.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = 202').get() as any;
    expect(notifCount.c).toBe(1);

    const detailRes = await app.request(`/api/forum/threads/${threadId}`, {
      headers: { Cookie: 'session=sess_author' },
    }, envObj());
    expect(detailRes.status).toBe(200);
    const detail: any = await detailRes.json();
    expect(detail.data.thread.reply_count).toBe(2);
    expect(detail.data.replies).toHaveLength(2);
  });

  it('enforces RBAC on pinning and thread deletion including super_admin', async () => {
    const t1: any = await (await app.request('/api/forum/threads', {
      method: 'POST',
      headers: { Cookie: 'session=sess_author', 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Diskusi Pertama', isi: 'Isi 1', kategori: 'kurikulum' }),
    }, envObj())).json();
    const t2: any = await (await app.request('/api/forum/threads', {
      method: 'POST',
      headers: { Cookie: 'session=sess_replier', 'Content-Type': 'application/json' },
      body: JSON.stringify({ judul: 'Diskusi Kedua', isi: 'Isi 2', kategori: 'kurikulum' }),
    }, envObj())).json();

    // Regular user cannot pin
    const userPin = await app.request(`/api/forum/threads/${t1.data.id}/pin`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_author' },
    }, envObj());
    expect(userPin.status).toBe(403);

    // super_admin can pin -> pinned thread sorts first
    const saPin = await app.request(`/api/forum/threads/${t1.data.id}/pin`, {
      method: 'PUT',
      headers: { Cookie: 'session=sess_sa' },
    }, envObj());
    expect(saPin.status).toBe(200);
    expect(((await saPin.json()) as any).data.is_pinned).toBe(true);

    const listed: any = await (await app.request('/api/forum/threads?kategori=kurikulum', {
      headers: { Cookie: 'session=sess_author' },
    }, envObj())).json();
    expect(listed.data[0].id).toBe(t1.data.id);

    // Non-owner cannot delete
    const otherDel = await app.request(`/api/forum/threads/${t1.data.id}`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_replier' },
    }, envObj());
    expect(otherDel.status).toBe(403);

    // super_admin can delete any thread
    const saDel = await app.request(`/api/forum/threads/${t1.data.id}`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_sa' },
    }, envObj());
    expect(saDel.status).toBe(200);

    // Owner can delete own thread
    const ownerDel = await app.request(`/api/forum/threads/${t2.data.id}`, {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_replier' },
    }, envObj());
    expect(ownerDel.status).toBe(200);
  });
});
