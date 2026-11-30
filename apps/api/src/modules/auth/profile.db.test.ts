import { randomUUID } from 'node:crypto';
import type { AuthResponse } from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { runDbTests } from '../../test/db';
import { codeOf } from '../../test/http';
import { testApp } from '../../test/shops';
import { cookieFor, createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+profile-';

const patch = (cookie: string | undefined, body: Record<string, unknown>) => {
  const req = request(testApp()).patch('/api/v1/auth/me');
  if (cookie) req.set('Cookie', cookie);
  return req.send(body);
};

describe('PATCH /api/v1/auth/me (no database)', () => {
  it('401 without session', async () => {
    const res = await patch(undefined, { name: 'Ali Hassan', phone: null });
    expect(res.status).toBe(401);
  });

  it('403 for admin', async () => {
    const res = await patch(cookieFor({ id: randomUUID(), role: 'admin' }), {
      name: 'Ali Hassan',
      phone: null,
    });
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('FORBIDDEN');
  });
});

describe.skipIf(!runDbTests)('PATCH /api/v1/auth/me (real database)', () => {
  let customer: TestUser;
  let barber: TestUser;

  beforeAll(async () => {
    customer = await createTestUser(PREFIX, 'customer', 'Old Name');
    barber = await createTestUser(PREFIX, 'barber', 'Old Barber');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('updates own name and phone', async () => {
    const res = await patch(customer.cookie, { name: 'Ali Hassan', phone: '03001234567' });
    expect(res.status).toBe(200);
    expect((res.body as AuthResponse).user).toMatchObject({
      id: customer.id,
      name: 'Ali Hassan',
      phone: '03001234567',
      email: customer.email,
    });
    const me = await request(testApp()).get('/api/v1/auth/me').set('Cookie', customer.cookie);
    expect((me.body as AuthResponse).user.name).toBe('Ali Hassan');
  });

  it('trims name and clears phone', async () => {
    const res = await patch(barber.cookie, { name: '  Usman Tariq  ', phone: null });
    expect(res.status).toBe(200);
    expect((res.body as AuthResponse).user).toMatchObject({ name: 'Usman Tariq', phone: null });
  });

  it('400 on bad phone', async () => {
    const res = await patch(customer.cookie, { name: 'Ali Hassan', phone: 'call me' });
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('400 when the body tries to change the email', async () => {
    const res = await patch(customer.cookie, {
      name: 'Ali Hassan',
      phone: null,
      email: 'other@example.com',
    });
    expect(res.status).toBe(400);
  });
});
