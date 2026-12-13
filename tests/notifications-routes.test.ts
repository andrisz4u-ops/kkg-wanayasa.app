// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import notificationsRoutes from '../src/routes/notifications';
import { migratedDatabase } from './helpers/migrated-db';

describe('Notifications Routes Integration (/api/notifications)', () => {
  let db: ReturnType<typeof migratedDatabase>;
  let app: Hono<any>;

  const envObj = () => ({ DB: db as any });

  beforeEach(() => {
    db = migratedDatabase();
    db.sqlite.exec(`
      INSERT INTO users(id, nama, email, password_hash, role, sekolah, is_approved, is_active) VALUES
        (301, 'Guru A', 'a301@test.local', 'h', 'user', 'SDN 1 Wanayasa', 1, 1),
        (302, 'Guru B', 'b302@test.local', 'h', 'user', 'SDN 2 Wanayasa', 1, 1);

      INSERT INTO sessions(id, user_id, expires_at) VALUES
        ('sess_a', 301, datetime('now', '+1 day')),
        ('sess_b', 302, datetime('now', '+1 day'));

      INSERT INTO notifications(id, user_id, title, message, type, link, is_read) VALUES
        (1, 301, 'Notif A1', 'Pesan 1 untuk A', 'info', '/materi', 0),
        (2, 301, 'Notif A2', 'Pesan 2 untuk A', 'success', '/forum', 0),
        (3, 301, 'Notif A3', 'Pesan 3 sudah dibaca', 'info', '/home', 1),
        (4, 302, 'Notif B1', 'Pesan rahasia untuk B', 'warning', '/admin', 0);
    `);

    app = new Hono();
    app.route('/api/notifications', notificationsRoutes);
  });

  afterEach(() => {
    db.close();
  });

  it('rejects unauthenticated requests across all endpoints with 401', async () => {
    expect((await app.request('/api/notifications', {}, envObj())).status).toBe(401);
    expect((await app.request('/api/notifications/unread-count', {}, envObj())).status).toBe(401);
    expect((await app.request('/api/notifications/1/read', { method: 'PUT' }, envObj())).status).toBe(401);
    expect((await app.request('/api/notifications/read-all', { method: 'PUT' }, envObj())).status).toBe(401);
    expect((await app.request('/api/notifications/1', { method: 'DELETE' }, envObj())).status).toBe(401);
  });

  it('strictly isolates notifications per user and blocks cross-user mark-read and delete', async () => {
    const listA: any = await (await app.request('/api/notifications', {
      headers: { Cookie: 'session=sess_a' },
    }, envObj())).json();
    const idsA = listA.data.notifications.map((n: any) => n.id);
    expect(idsA).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(idsA).not.toContain(4);

    // User A cannot mark User B's notification #4 as read
    const crossRead = await app.request('/api/notifications/4/read', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_a' },
    }, envObj());
    expect(crossRead.status).toBe(404);

    // User A cannot delete User B's notification #4
    const crossDel = await app.request('/api/notifications/4', {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_a' },
    }, envObj());
    expect(crossDel.status).toBe(404);

    // Verify B's notification is still unread and intact
    const countB: any = await (await app.request('/api/notifications/unread-count', {
      headers: { Cookie: 'session=sess_b' },
    }, envObj())).json();
    expect(countB.data.count).toBe(1);
  });

  it('tracks unread-count, unread filter, single mark-read, read-all, and delete accurately', async () => {
    const unreadInit: any = await (await app.request('/api/notifications/unread-count', {
      headers: { Cookie: 'session=sess_a' },
    }, envObj())).json();
    expect(unreadInit.data.count).toBe(2);

    const unreadList: any = await (await app.request('/api/notifications?unread=true', {
      headers: { Cookie: 'session=sess_a' },
    }, envObj())).json();
    expect(unreadList.data.notifications).toHaveLength(2);

    // Mark notification #1 read
    const markOne = await app.request('/api/notifications/1/read', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_a' },
    }, envObj());
    expect(markOne.status).toBe(200);

    const unreadAfterOne: any = await (await app.request('/api/notifications/unread-count', {
      headers: { Cookie: 'session=sess_a' },
    }, envObj())).json();
    expect(unreadAfterOne.data.count).toBe(1);

    // Mark all read
    const markAll = await app.request('/api/notifications/read-all', {
      method: 'PUT',
      headers: { Cookie: 'session=sess_a' },
    }, envObj());
    expect(markAll.status).toBe(200);

    const unreadAfterAll: any = await (await app.request('/api/notifications/unread-count', {
      headers: { Cookie: 'session=sess_a' },
    }, envObj())).json();
    expect(unreadAfterAll.data.count).toBe(0);

    // Delete notification #2
    const delRes = await app.request('/api/notifications/2', {
      method: 'DELETE',
      headers: { Cookie: 'session=sess_a' },
    }, envObj());
    expect(delRes.status).toBe(200);

    const listAfterDel: any = await (await app.request('/api/notifications', {
      headers: { Cookie: 'session=sess_a' },
    }, envObj())).json();
    expect(listAfterDel.data.notifications).toHaveLength(2);
  });
});
