import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, AuthResponse } from '@barber/shared';
import { and, eq, isNull, like } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { db, pool } from '../../db/client';
import { refreshTokens, users } from '../../db/schema';
import { verifyPassword } from '../../lib/password';
import { runDbTests } from '../../test/db';

const EMAIL_PREFIX = 'test+changepw-';
const PASSWORD = 'secret123';
const NEW_PASSWORD = 'newsecret456';

const app = () => createApp({ pingDb: () => Promise.resolve() });
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

function cookieValue(res: { headers: Record<string, unknown> }, name: string) {
  const raw = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  const cookie = raw.find((c) => c.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1).split(';')[0] ?? '') : undefined;
}

/** Registers a user and logs in a second time, so the user has two sessions ("devices"). */
async function userWithTwoSessions() {
  const email = `${EMAIL_PREFIX}${randomUUID()}@example.com`;
  const reg = await request(app()).post('/api/v1/auth/register').send({
    role: 'barber',
    name: 'Password Tester',
    email,
    phone: '03001234567',
    password: PASSWORD,
  });
  expect(reg.status).toBe(201);
  const login = await request(app()).post('/api/v1/auth/login').send({ email, password: PASSWORD });
  return {
    id: (reg.body as AuthResponse).user.id,
    email,
    accessCookie: `access_token=${cookieValue(reg, 'access_token')}`,
    otherRefresh: cookieValue(login, 'refresh_token')!,
  };
}

const change = (cookie: string | undefined, body: Record<string, unknown>) => {
  const req = request(app()).post('/api/v1/auth/change-password');
  if (cookie) req.set('Cookie', cookie);
  return req.send(body);
};

async function hashOf(id: string) {
  const [row] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, id));
  return row!.passwordHash!;
}

describe.skipIf(!runDbTests)('POST /api/v1/auth/change-password (real database)', () => {
  afterAll(async () => {
    await db.delete(users).where(like(users.email, `${EMAIL_PREFIX}%`));
    await pool.end();
  });

  it('change password with correct current password', async () => {
    const user = await userWithTwoSessions();
    const res = await change(user.accessCookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Password changed. Other devices were logged out.' });
    expect(await verifyPassword(NEW_PASSWORD, await hashOf(user.id))).toBe(true);
    expect(cookieValue(res, 'access_token')).toBeTruthy();
    expect(cookieValue(res, 'refresh_token')).toBeTruthy();
  });

  it('wrong current password returns 400 WRONG_PASSWORD', async () => {
    const user = await userWithTwoSessions();
    const res = await change(user.accessCookie, {
      currentPassword: 'notmypass1',
      newPassword: NEW_PASSWORD,
    });
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('WRONG_PASSWORD');
    expect(await verifyPassword(PASSWORD, await hashOf(user.id))).toBe(true);
  });

  it('change password revokes other refresh tokens and keeps this session', async () => {
    const user = await userWithTwoSessions();
    const res = await change(user.accessCookie, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    const newRefresh = cookieValue(res, 'refresh_token')!;

    const other = await request(app())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${user.otherRefresh}`);
    expect(other.status).toBe(401);
    const mine = await request(app())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${newRefresh}`);
    expect(mine.status).toBe(200);

    const active = await db
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(and(eq(refreshTokens.userId, user.id), isNull(refreshTokens.revokedAt)));
    expect(active).toHaveLength(1);
  });

  it('new password equal to current returns 400', async () => {
    const user = await userWithTwoSessions();
    const res = await change(user.accessCookie, {
      currentPassword: PASSWORD,
      newPassword: PASSWORD,
    });
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
  });

  it('change password leaves other users untouched', async () => {
    const user = await userWithTwoSessions();
    const bystander = await userWithTwoSessions();
    const before = await hashOf(bystander.id);
    await change(user.accessCookie, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(await hashOf(bystander.id)).toBe(before);
  });

  it('401 without login', async () => {
    const res = await change(undefined, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(401);
  });
});
