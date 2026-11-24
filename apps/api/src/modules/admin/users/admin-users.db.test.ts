import { randomUUID } from 'node:crypto';
import type { AdminUserDetail, AdminUserList, AuthResponse } from '@barber/shared';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../../db/client';
import { adminLogs } from '../../../db/schema';
import { runDbTests } from '../../../test/db';
import { codeOf, detailsOf } from '../../../test/http';
import { createPublicShop, testApp } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';

const PREFIX = 'test+admin-users-';
const PASSWORD = 'secret123';
const CITY = `Userville ${randomUUID().slice(0, 8)}`;

let admin: TestUser;

/** A customer registered through the API, so it has a real password and a refresh cookie. */
async function registered(name = 'Real Customer') {
  const email = `${PREFIX}${randomUUID()}@example.com`;
  const res = await request(testApp())
    .post('/api/v1/auth/register')
    .send({ role: 'customer', name, email, phone: '03001234567', password: PASSWORD });
  expect(res.status).toBe(201);
  const cookies = (res.headers['set-cookie'] as unknown as string[]) ?? [];
  const refresh = cookies.find((c) => c.startsWith('refresh_token='))!.split(';')[0]!;
  return { id: (res.body as AuthResponse).user.id, email, refresh };
}

const patch = (id: string, body: object) =>
  request(testApp()).patch(`/api/v1/admin/users/${id}`).set('Cookie', admin.cookie).send(body);

const login = (email: string) =>
  request(testApp()).post('/api/v1/auth/login').send({ email, password: PASSWORD });

describe.skipIf(!runDbTests)('admin users (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Users Admin');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('searches name and email case-insensitively, with wildcards escaped', async () => {
    const tag = randomUUID().slice(0, 8);
    const u = await createTestUser(PREFIX, 'customer', `Zainab ${tag}`);
    const byName = await request(testApp())
      .get(`/api/v1/admin/users?q=${encodeURIComponent(`ZAINAB ${tag}`)}`)
      .set('Cookie', admin.cookie);
    expect((byName.body as AdminUserList).data.map((x) => x.id)).toEqual([u.id]);
    const byEmail = await request(testApp())
      .get(`/api/v1/admin/users?q=${encodeURIComponent(u.email.toUpperCase())}`)
      .set('Cookie', admin.cookie);
    expect((byEmail.body as AdminUserList).data.map((x) => x.id)).toEqual([u.id]);
    const wild = await request(testApp())
      .get(`/api/v1/admin/users?q=${encodeURIComponent(`${tag}%`)}`)
      .set('Cookie', admin.cookie);
    expect((wild.body as AdminUserList).data).toEqual([]);
  });

  it('filters by role and status, never returns password_hash', async () => {
    const res = await request(testApp())
      .get('/api/v1/admin/users?role=admin&status=active&limit=50')
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    const body = res.body as AdminUserList;
    expect(body.data.every((u) => u.role === 'admin' && u.isActive)).toBe(true);
    expect(body.data.map((u) => u.id)).toContain(admin.id);
    expect(JSON.stringify(body)).not.toMatch(/password/i);
  });

  it('barber rows include their shop', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Owner Row Cuts', city: CITY });
    const res = await request(testApp())
      .get(`/api/v1/admin/users?q=${encodeURIComponent(s.user.email)}`)
      .set('Cookie', admin.cookie);
    expect((res.body as AdminUserList).data[0]?.shop).toEqual({
      id: s.shop.id,
      name: 'Owner Row Cuts',
      status: 'approved',
    });
  });

  it('deactivate revokes sessions: login → 403 ACCOUNT_DISABLED, refresh → 401, logged', async () => {
    const u = await registered();
    const res = await patch(u.id, { isActive: false, reason: 'Spam bookings' });
    expect(res.status).toBe(200);
    expect((res.body as AdminUserDetail).isActive).toBe(false);
    expect((res.body as AdminUserDetail).history[0]).toMatchObject({
      action: 'user.deactivate',
      label: u.email,
      details: { reason: 'Spam bookings', role: 'customer' },
    });

    const denied = await login(u.email);
    expect(denied.status).toBe(403);
    expect(codeOf(denied)).toBe('ACCOUNT_DISABLED');

    const refresh = await request(testApp()).post('/api/v1/auth/refresh').set('Cookie', u.refresh);
    expect(refresh.status).toBe(401);
  });

  it("deactivated barber's shop disappears from its public profile", async () => {
    const s = await createPublicShop(PREFIX, { name: 'Gone Owner Cuts', city: CITY });
    expect((await patch(s.user.id, { isActive: false, reason: 'Fraud' })).status).toBe(200);
    const profile = await request(testApp()).get(`/api/v1/shops/${s.shop.slug}`);
    expect(profile.status).toBe(404);
  });

  it('reactivate → login works again', async () => {
    const u = await registered();
    await patch(u.id, { isActive: false, reason: 'Testing' });
    const res = await patch(u.id, { isActive: true });
    expect(res.status).toBe(200);
    expect((await login(u.email)).status).toBe(200);
  });

  it('a reason is required to deactivate (400)', async () => {
    const u = await createTestUser(PREFIX, 'customer');
    const res = await patch(u.id, { isActive: false });
    expect(res.status).toBe(400);
  });

  it('cannot change self → 409 CANNOT_CHANGE_SELF', async () => {
    const res = await patch(admin.id, { isActive: false, reason: 'Oops' });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('CANNOT_CHANGE_SELF');
  });

  it('already inactive → 409 INVALID_USER_STATUS and no second log row', async () => {
    const u = await createTestUser(PREFIX, 'customer');
    await patch(u.id, { isActive: false, reason: 'First' });
    const res = await patch(u.id, { isActive: false, reason: 'Second' });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('INVALID_USER_STATUS');
    expect(detailsOf(res)).toEqual({ current: 'inactive' });
    const logs = await db
      .select()
      .from(adminLogs)
      .where(and(eq(adminLogs.targetType, 'user'), eq(adminLogs.targetId, u.id)));
    expect(logs).toHaveLength(1);
  });

  it('detail has stats; unknown id → 404 USER_NOT_FOUND', async () => {
    const u = await createTestUser(PREFIX, 'customer');
    const ok = await request(testApp())
      .get(`/api/v1/admin/users/${u.id}`)
      .set('Cookie', admin.cookie);
    expect((ok.body as AdminUserDetail).stats).toEqual({
      bookingsTotal: 0,
      bookingsUpcoming: 0,
      reviews: 0,
      shopBookingsUpcoming: 0,
    });
    const missing = await request(testApp())
      .get(`/api/v1/admin/users/${randomUUID()}`)
      .set('Cookie', admin.cookie);
    expect(missing.status).toBe(404);
    expect(codeOf(missing)).toBe('USER_NOT_FOUND');
    expect(codeOf(await patch(randomUUID(), { isActive: true }))).toBe('USER_NOT_FOUND');
  });
});
