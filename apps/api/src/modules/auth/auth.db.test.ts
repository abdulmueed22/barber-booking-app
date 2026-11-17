import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, AuthResponse } from '@barber/shared';
import { eq, inArray, like, sql } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { db, pool } from '../../db/client';
import { refreshTokens, users } from '../../db/schema';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  hashToken,
  signAccessToken,
} from '../../lib/tokens';
import { runDbTests } from '../../test/db';

const EMAIL_PREFIX = 'test+auth-';
const PASSWORD = 'secret123';

/** A fresh app per call, so the per-app rate limiters never carry over between tests. */
const app = () => createApp({ pingDb: () => Promise.resolve() });

const newEmail = () => `${EMAIL_PREFIX}${randomUUID()}@example.com`;

function registerBody(overrides: Record<string, unknown> = {}) {
  return {
    role: 'customer',
    name: 'Test User',
    email: newEmail(),
    phone: '03001234567',
    password: PASSWORD,
    ...overrides,
  };
}

type CookieJar = { access?: string; refresh?: string; raw: string[] };

function cookiesOf(res: { headers: Record<string, unknown> }): CookieJar {
  const raw = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  const value = (name: string) => {
    const cookie = raw.find((c) => c.startsWith(`${name}=`));
    return cookie
      ? decodeURIComponent(cookie.slice(name.length + 1).split(';')[0] ?? '')
      : undefined;
  };
  return { access: value('access_token'), refresh: value('refresh_token'), raw };
}

const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const userOf = (res: { body: unknown }) => (res.body as AuthResponse).user;

async function registerUser(overrides: Record<string, unknown> = {}) {
  const body = registerBody(overrides);
  const res = await request(app()).post('/api/v1/auth/register').send(body);
  expect(res.status).toBe(201);
  return { body, user: userOf(res), cookies: cookiesOf(res) };
}

const refreshWith = (token: string) =>
  request(app()).post('/api/v1/auth/refresh').set('Cookie', `refresh_token=${token}`);

const meWith = (token: string) =>
  request(app()).get('/api/v1/auth/me').set('Cookie', `access_token=${token}`);

async function tokenRow(raw: string) {
  const [row] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, hashToken(raw)));
  return row;
}

describe.skipIf(!runDbTests)('auth routes (real database)', () => {
  afterAll(async () => {
    await db.delete(users).where(like(users.email, `${EMAIL_PREFIX}%`));
    await pool.end();
  });

  describe('POST /api/v1/auth/register', () => {
    it('201 customer sets both cookies and returns no hashes', async () => {
      const body = registerBody();
      const res = await request(app()).post('/api/v1/auth/register').send(body);

      expect(res.status).toBe(201);
      expect(userOf(res)).toMatchObject({
        name: 'Test User',
        email: body.email,
        phone: '03001234567',
        role: 'customer',
        emailVerified: false,
        avatarUrl: null,
      });
      const cookies = cookiesOf(res);
      expect(cookies.access).toBeTruthy();
      expect(cookies.refresh).toBeTruthy();
      expect(cookies.raw.every((c) => c.includes('HttpOnly'))).toBe(true);
      expect(res.text).not.toMatch(/hash/i);
      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('201 barber', async () => {
      const { user } = await registerUser({ role: 'barber' });
      expect(user.role).toBe('barber');
    });

    it('400 for role admin', async () => {
      const res = await request(app())
        .post('/api/v1/auth/register')
        .send(registerBody({ role: 'admin' }));

      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    });

    it('400 for weak password', async () => {
      const res = await request(app())
        .post('/api/v1/auth/register')
        .send(registerBody({ password: 'password' }));

      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    });

    it('400 without phone', async () => {
      const { phone: _phone, ...body } = registerBody();
      const res = await request(app()).post('/api/v1/auth/register').send(body);

      expect(res.status).toBe(400);
    });

    it('409 EMAIL_TAKEN for the same email in another case', async () => {
      const { body } = await registerUser();
      const res = await request(app())
        .post('/api/v1/auth/register')
        .send(registerBody({ email: body.email.toUpperCase() }));

      expect(res.status).toBe(409);
      expect(errorOf(res).code).toBe('EMAIL_TAKEN');
    });

    it('stores email lowercase', async () => {
      const email = newEmail();
      const { user } = await registerUser({ email: `  ${email.toUpperCase()} ` });

      const [row] = await db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, user.id));
      expect(row?.email).toBe(email);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('200 sets cookies and updates last_login_at', async () => {
      const { body, user } = await registerUser();
      const res = await request(app())
        .post('/api/v1/auth/login')
        .send({ email: body.email, password: PASSWORD });

      expect(res.status).toBe(200);
      expect(userOf(res).id).toBe(user.id);
      expect(cookiesOf(res).access).toBeTruthy();
      expect(cookiesOf(res).refresh).toBeTruthy();
      const [row] = await db
        .select({ lastLoginAt: users.lastLoginAt })
        .from(users)
        .where(eq(users.id, user.id));
      expect(row?.lastLoginAt).toBeInstanceOf(Date);
    });

    it('401 INVALID_CREDENTIALS for wrong password', async () => {
      const { body } = await registerUser();
      const res = await request(app())
        .post('/api/v1/auth/login')
        .send({ email: body.email, password: 'wrong-pass1' });

      expect(res.status).toBe(401);
      expect(errorOf(res)).toEqual({
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is incorrect',
      });
      expect(cookiesOf(res).access).toBeUndefined();
    });

    it('401 with the same message for an unknown email', async () => {
      const res = await request(app())
        .post('/api/v1/auth/login')
        .send({ email: newEmail(), password: PASSWORD });

      expect(res.status).toBe(401);
      expect(errorOf(res)).toEqual({
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is incorrect',
      });
    });

    it('403 ACCOUNT_DISABLED for an inactive user', async () => {
      const { body, user } = await registerUser();
      await db.update(users).set({ isActive: false }).where(eq(users.id, user.id));

      const res = await request(app())
        .post('/api/v1/auth/login')
        .send({ email: body.email, password: PASSWORD });

      expect(res.status).toBe(403);
      expect(errorOf(res).code).toBe('ACCOUNT_DISABLED');
    });

    it('400 for a missing password', async () => {
      const res = await request(app()).post('/api/v1/auth/login').send({ email: newEmail() });

      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('200 returns the user with a valid cookie', async () => {
      const { user, cookies } = await registerUser();
      const res = await meWith(cookies.access!);

      expect(res.status).toBe(200);
      expect(userOf(res)).toEqual(user);
    });

    it('401 without a cookie', async () => {
      const res = await request(app()).get('/api/v1/auth/me');

      expect(res.status).toBe(401);
      expect(errorOf(res).code).toBe('UNAUTHORIZED');
    });

    it('401 with an expired token', async () => {
      const { user } = await registerUser();
      const expired = jwt.sign({ role: 'customer' }, process.env.JWT_ACCESS_SECRET!, {
        algorithm: 'HS256',
        subject: user.id,
        issuer: ACCESS_TOKEN_ISSUER,
        audience: ACCESS_TOKEN_AUDIENCE,
        expiresIn: -60,
      });

      expect((await meWith(expired)).status).toBe(401);
    });

    it('401 with a token signed by another secret', async () => {
      const { user } = await registerUser();
      const forged = signAccessToken({ id: user.id, role: 'admin' }, 'z'.repeat(40));

      expect((await meWith(forged)).status).toBe(401);
    });

    it('401 after the user is deactivated', async () => {
      const { user, cookies } = await registerUser();
      await db.update(users).set({ isActive: false }).where(eq(users.id, user.id));

      expect((await meWith(cookies.access!)).status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('200 rotates the token and revokes the old row with replaced_by_id', async () => {
      const { user, cookies } = await registerUser();
      const res = await refreshWith(cookies.refresh!);

      expect(res.status).toBe(200);
      expect(userOf(res).id).toBe(user.id);
      const next = cookiesOf(res);
      expect(next.refresh).toBeTruthy();
      expect(next.refresh).not.toBe(cookies.refresh);
      expect(next.access).toBeTruthy();

      const oldRow = await tokenRow(cookies.refresh!);
      const newRow = await tokenRow(next.refresh!);
      expect(oldRow?.revokedAt).toBeInstanceOf(Date);
      expect(oldRow?.replacedById).toBe(newRow?.id);
      expect(newRow?.revokedAt).toBeNull();
    });

    it('401 without a cookie', async () => {
      const res = await request(app()).post('/api/v1/auth/refresh');

      expect(res.status).toBe(401);
      expect(errorOf(res).code).toBe('UNAUTHORIZED');
    });

    it('401 for an unknown token and clears cookies', async () => {
      const res = await refreshWith('x'.repeat(86));

      expect(res.status).toBe(401);
      expect(cookiesOf(res).raw.some((c) => c.startsWith('refresh_token=;'))).toBe(true);
    });

    it('401 for an expired token', async () => {
      const { cookies } = await registerUser();
      await db
        .update(refreshTokens)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(refreshTokens.tokenHash, hashToken(cookies.refresh!)));

      expect((await refreshWith(cookies.refresh!)).status).toBe(401);
    });

    it('reused token after 30 s returns 401 and revokes every token of the user', async () => {
      const { user, cookies, body } = await registerUser();
      // A second session on another device.
      const other = await request(app())
        .post('/api/v1/auth/login')
        .send({ email: body.email, password: PASSWORD });
      const rotated = cookiesOf(await refreshWith(cookies.refresh!));
      // Pretend the rotation happened 31 s ago.
      await db
        .update(refreshTokens)
        .set({ revokedAt: sql`now() - interval '31 seconds'` })
        .where(eq(refreshTokens.tokenHash, hashToken(cookies.refresh!)));

      const res = await refreshWith(cookies.refresh!);

      expect(res.status).toBe(401);
      const active = await db
        .select({ id: refreshTokens.id })
        .from(refreshTokens)
        .where(sql`${refreshTokens.userId} = ${user.id} and ${refreshTokens.revokedAt} is null`);
      expect(active).toHaveLength(0);
      expect((await refreshWith(rotated.refresh!)).status).toBe(401);
      expect((await refreshWith(cookiesOf(other).refresh!)).status).toBe(401);
    });

    it('reused token within 30 s returns 200', async () => {
      const { cookies } = await registerUser();
      expect((await refreshWith(cookies.refresh!)).status).toBe(200);

      const again = await refreshWith(cookies.refresh!);

      expect(again.status).toBe(200);
      expect(cookiesOf(again).refresh).toBeTruthy();
    });

    it('rotated token within 30 s returns 401 after logout', async () => {
      const { cookies } = await registerUser();
      const rotated = cookiesOf(await refreshWith(cookies.refresh!));
      await request(app())
        .post('/api/v1/auth/logout')
        .set('Cookie', `refresh_token=${rotated.refresh}`);

      expect((await refreshWith(cookies.refresh!)).status).toBe(401);
    });

    it('two parallel refreshes with the same token both return 200', async () => {
      const { cookies } = await registerUser();
      const [a, b] = await Promise.all([
        refreshWith(cookies.refresh!),
        refreshWith(cookies.refresh!),
      ]);

      expect([a.status, b.status]).toEqual([200, 200]);
      expect(cookiesOf(a).refresh).not.toBe(cookiesOf(b).refresh);
    });

    it('401 for an inactive user', async () => {
      const { user, cookies } = await registerUser();
      await db.update(users).set({ isActive: false }).where(eq(users.id, user.id));

      expect((await refreshWith(cookies.refresh!)).status).toBe(401);
    });

    it('new access token carries the current role', async () => {
      const { user, cookies } = await registerUser();
      await db.update(users).set({ role: 'barber' }).where(eq(users.id, user.id));

      const res = await refreshWith(cookies.refresh!);
      const me = await meWith(cookiesOf(res).access!);

      expect(userOf(me).role).toBe('barber');
      const claims = jwt.decode(cookiesOf(res).access!) as { role: string };
      expect(claims.role).toBe('barber');
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('204 clears both cookies and revokes the token', async () => {
      const { cookies } = await registerUser();
      const res = await request(app())
        .post('/api/v1/auth/logout')
        .set('Cookie', `refresh_token=${cookies.refresh}; access_token=${cookies.access}`);

      expect(res.status).toBe(204);
      const cleared = cookiesOf(res).raw;
      expect(cleared.some((c) => c.startsWith('access_token=;'))).toBe(true);
      expect(cleared.some((c) => c.startsWith('refresh_token=;'))).toBe(true);
      expect((await tokenRow(cookies.refresh!))?.revokedAt).toBeInstanceOf(Date);
    });

    it('204 without a cookie', async () => {
      expect((await request(app()).post('/api/v1/auth/logout')).status).toBe(204);
    });

    it('refresh with a logged-out token returns 401', async () => {
      const { cookies } = await registerUser();
      await request(app())
        .post('/api/v1/auth/logout')
        .set('Cookie', `refresh_token=${cookies.refresh}`);

      expect((await refreshWith(cookies.refresh!)).status).toBe(401);
    });
  });

  it('no auth response body contains passwordHash or tokenHash', async () => {
    const { body, cookies } = await registerUser();
    const responses = await Promise.all([
      request(app()).post('/api/v1/auth/login').send({ email: body.email, password: PASSWORD }),
      meWith(cookies.access!),
      refreshWith(cookies.refresh!),
    ]);
    for (const res of responses) {
      expect(res.text).not.toMatch(/passwordHash|password_hash|tokenHash|token_hash|\$2[ab]\$/);
    }
  });

  it('stores refresh tokens only as hashes', async () => {
    const { user, cookies } = await registerUser();
    const rows = await db
      .select({ tokenHash: refreshTokens.tokenHash })
      .from(refreshTokens)
      .where(inArray(refreshTokens.userId, [user.id]));

    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.tokenHash)).not.toContain(cookies.refresh);
    expect(rows.map((r) => r.tokenHash)).toContain(hashToken(cookies.refresh!));
  });
});
