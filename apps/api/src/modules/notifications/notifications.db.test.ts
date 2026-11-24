import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, Notification, NotificationList } from '@barber/shared';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { notifications } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+notif-api-';
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;

/** Inserts rows for a user, oldest first (each one minute newer than the last). */
async function seedRows(user: TestUser, n: number, read = 0): Promise<string[]> {
  const rows = await db
    .insert(notifications)
    .values(
      Array.from({ length: n }, (_, i) => ({
        userId: user.id,
        type: 'booking_created',
        title: `Item ${i + 1}`,
        body: null,
        link: '/barber/bookings',
        createdAt: sql`now() - make_interval(mins => ${n - i})`,
        readAt: i < read ? sql`now()` : null,
      })),
    )
    .returning({ id: notifications.id });
  return rows.map((r) => r.id);
}

const list = (user: TestUser, query = '') =>
  request(testApp()).get(`/api/v1/notifications${query}`).set('Cookie', user.cookie);
const unreadOf = async (user: TestUser) =>
  ((await list(user)).body as NotificationList).meta.unreadCount;
const markRead = (user: TestUser, id: string) =>
  request(testApp()).patch(`/api/v1/notifications/${id}/read`).set('Cookie', user.cookie);
const readAll = (user: TestUser) =>
  request(testApp()).post('/api/v1/notifications/read-all').set('Cookie', user.cookie);

describe.skipIf(!runDbTests)('notifications API (real database)', () => {
  let barber: TestUser;
  let other: TestUser;

  beforeAll(async () => {
    barber = await createTestUser(PREFIX, 'barber', 'Bell Barber');
    other = await createTestUser(PREFIX, 'customer', 'Other Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('lists own notifications newest first with unreadCount', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Lister');
    await seedRows(user, 3, 1); // Item 1 is read
    await seedRows(other, 2);

    const res = await list(user);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    const body = res.body as NotificationList;
    expect(body.data.map((n) => n.title)).toEqual(['Item 3', 'Item 2', 'Item 1']);
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 3, unreadCount: 2 });
    expect(Object.keys(body.data[0]!).sort()).toEqual(
      ['body', 'createdAt', 'id', 'link', 'readAt', 'title', 'type'].sort(),
    );
  });

  it('unread=1 filters, and unreadCount stays the total unread', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Filterer');
    await seedRows(user, 4, 2);

    const res = await list(user, '?unread=1&limit=1');

    const body = res.body as NotificationList;
    expect(body.data).toHaveLength(1);
    expect(body.data[0]?.readAt).toBeNull();
    expect(body.meta).toEqual({ page: 1, limit: 1, total: 2, unreadCount: 2 });
  });

  it('limit over 50 → 400', async () => {
    const res = await list(other, '?limit=51');
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('401 without session', async () => {
    const app = testApp();
    expect((await request(app).get('/api/v1/notifications')).status).toBe(401);
    expect((await request(app).post('/api/v1/notifications/read-all')).status).toBe(401);
    expect((await request(app).patch(`/api/v1/notifications/${randomUUID()}/read`)).status).toBe(
      401,
    );
  });

  it('PATCH marks own row read', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Reader');
    const [id] = await seedRows(user, 1);

    const res = await markRead(user, id!);

    expect(res.status).toBe(200);
    expect((res.body as Notification).readAt).not.toBeNull();
    expect(await unreadOf(user)).toBe(0);
  });

  it('PATCH is idempotent', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Twice');
    const [id] = await seedRows(user, 1);
    const first = (await markRead(user, id!)).body as Notification;

    const second = await markRead(user, id!);

    expect(second.status).toBe(200);
    expect((second.body as Notification).readAt).toBe(first.readAt);
  });

  it("PATCH another user's row → 403 NOT_OWNER", async () => {
    const [id] = await seedRows(other, 1);

    const res = await markRead(barber, id!);

    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('NOT_OWNER');
    const [row] = await db
      .select({ readAt: notifications.readAt })
      .from(notifications)
      .where(eq(notifications.id, id!));
    expect(row?.readAt).toBeNull();
  });

  it('PATCH unknown id → 404, malformed id → 400', async () => {
    const res = await markRead(barber, randomUUID());
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('NOTIFICATION_NOT_FOUND');
    expect((await markRead(barber, 'not-a-uuid')).status).toBe(400);
  });

  it('read-all only touches own rows', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Sweeper');
    const victim = await createTestUser(PREFIX, 'customer', 'Bystander');
    await seedRows(user, 3, 1);
    await seedRows(victim, 2);

    const res = await readAll(user);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ updated: 2 });
    expect(await unreadOf(user)).toBe(0);
    expect(await unreadOf(victim)).toBe(2);
  });

  it('admin and barber can read their own rows', async () => {
    const admin = await createTestUser(PREFIX, 'admin', 'Bell Admin');
    for (const user of [admin, barber]) {
      const [id] = await seedRows(user, 1);
      expect((await list(user)).status).toBe(200);
      expect((await markRead(user, id!)).status).toBe(200);
      expect((await readAll(user)).status).toBe(200);
    }
  });
});
