import { randomUUID } from 'node:crypto';
import type { AuthUser } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { users } from '../../db/schema';
import type { GoogleProfile } from '../../lib/google-oauth';
import { runDbTests } from '../../test/db';
import { createFakeGoogle } from '../../test/fake-google';
import { codeOf } from '../../test/http';
import { testApp } from '../../test/shops';
import { cookieFor, createTestUser, deleteTestUsers } from '../../test/users';
import { STATE_COOKIE } from './google-controller';

const PREFIX = 'test+google-';

function setCookies(res: { headers: Record<string, unknown> }): string[] {
  return (res.headers['set-cookie'] as string[] | undefined) ?? [];
}
function cookieValue(res: { headers: Record<string, unknown> }, name: string) {
  const cookie = setCookies(res).find((c) => c.startsWith(`${name}=`));
  return cookie ? cookie.slice(name.length + 1).split(';')[0] : undefined;
}

function profile(over: Partial<GoogleProfile> = {}): GoogleProfile {
  const id = randomUUID().slice(0, 8);
  return {
    sub: `sub-${id}`,
    email: `${PREFIX}${id}@example.com`,
    emailVerified: true,
    name: 'Google Person',
    picture: 'https://lh3.googleusercontent.com/a/photo',
    ...over,
  };
}

/** Runs start → callback with the fake Google, like a browser following the redirects. */
async function signIn(google: ReturnType<typeof createFakeGoogle>, who: GoogleProfile, query = '') {
  const app = testApp({ google });
  const start = await request(app).get(`/api/v1/auth/google${query}`);
  expect(start.status).toBe(302);
  const state = new URL(start.headers.location as string).searchParams.get('state')!;
  const code = `code-${randomUUID()}`;
  google.codes.set(code, who);
  return request(app)
    .get(`/api/v1/auth/google/callback?code=${code}&state=${state}`)
    .set('Cookie', `${STATE_COOKIE}=${cookieValue(start, STATE_COOKIE)}`);
}

async function userByEmail(email: string) {
  const [row] = await db
    .select({
      id: users.id,
      role: users.role,
      googleSub: users.googleSub,
      hash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email));
  return row;
}

describe('Google sign-in routes (no database)', () => {
  it('providers reports false when unconfigured', async () => {
    const res = await request(testApp({ google: null })).get('/api/v1/auth/providers');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { google: false } });
  });

  it('providers reports true with a client', async () => {
    const res = await request(testApp({ google: createFakeGoogle() })).get(
      '/api/v1/auth/providers',
    );
    expect(res.body).toEqual({ data: { google: true } });
  });

  it('start returns 503 when disabled', async () => {
    const res = await request(testApp({ google: null })).get('/api/v1/auth/google');
    expect(res.status).toBe(503);
    expect(codeOf(res)).toBe('GOOGLE_DISABLED');
  });

  it('start redirects to Google with an S256 challenge and sets oauth_state', async () => {
    const res = await request(testApp({ google: createFakeGoogle() })).get(
      '/api/v1/auth/google?next=%2Faccount%2Fbookings',
    );
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location as string);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toMatch(/\/api\/v1\/auth\/google\/callback$/);
    const cookie = setCookies(res).find((c) => c.startsWith(`${STATE_COOKIE}=`))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth\/google/);
  });

  it('start rejects an absolute next URL (400)', async () => {
    const res = await request(testApp({ google: createFakeGoogle() })).get(
      '/api/v1/auth/google?next=https%3A%2F%2Fevil.example',
    );
    expect(res.status).toBe(400);
  });

  it('callback rejects a bad state', async () => {
    const google = createFakeGoogle();
    const app = testApp({ google });
    const start = await request(app).get('/api/v1/auth/google');
    const res = await request(app)
      .get('/api/v1/auth/google/callback?code=x&state=not-the-state')
      .set('Cookie', `${STATE_COOKIE}=${cookieValue(start, STATE_COOKIE)}`);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/login?error=google_failed');
    expect(cookieValue(res, 'access_token')).toBeUndefined();
    expect(google.calls).toHaveLength(0);
  });

  it('callback without the state cookie fails', async () => {
    const res = await request(testApp({ google: createFakeGoogle() })).get(
      '/api/v1/auth/google/callback?code=x&state=y',
    );
    expect(res.headers.location).toBe('/login?error=google_failed');
  });

  it('callback refuses an unverified Google email', async () => {
    const res = await signIn(createFakeGoogle(), profile({ emailVerified: false }));
    expect(res.headers.location).toBe('/login?error=google_email_unverified');
    expect(cookieValue(res, 'access_token')).toBeUndefined();
  });
});

describe.skipIf(!runDbTests)('Google sign-in (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('callback creates a customer and sets session cookies', async () => {
    const google = createFakeGoogle();
    const who = profile();
    const res = await signIn(google, who, '?next=%2Fshops%2Ffade-studio');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/shops/fade-studio');
    expect(cookieValue(res, 'access_token')).toBeTruthy();
    expect(cookieValue(res, 'refresh_token')).toBeTruthy();
    const row = await userByEmail(who.email);
    expect(row).toMatchObject({ role: 'customer', googleSub: who.sub, hash: null });
    // The code was exchanged with the PKCE verifier that matches the challenge.
    expect(google.calls[0]!.codeVerifier.length).toBeGreaterThanOrEqual(43);

    const me = await request(testApp())
      .get('/api/v1/auth/me')
      .set('Cookie', `access_token=${cookieValue(res, 'access_token')}`);
    expect((me.body as { user: AuthUser }).user).toMatchObject({
      email: who.email,
      emailVerified: true,
      avatarUrl: who.picture,
      hasPassword: false,
    });
  });

  it('callback with role=barber creates a barber and lands on /barber', async () => {
    const who = profile();
    const res = await signIn(createFakeGoogle(), who, '?role=barber');
    expect(res.headers.location).toBe('/barber');
    expect((await userByEmail(who.email))?.role).toBe('barber');
  });

  it('a second sign-in finds the account by Google id', async () => {
    const google = createFakeGoogle();
    const who = profile();
    await signIn(google, who);
    const again = await signIn(google, {
      ...who,
      email: `${PREFIX}changed-${randomUUID()}@example.com`,
    });
    expect(again.headers.location).toBe('/');
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.googleSub, who.sub));
    expect(rows).toHaveLength(1);
  });

  it('callback links an existing verified-email account', async () => {
    const existing = await createTestUser(PREFIX, 'customer', 'Password User');
    const who = profile({ email: existing.email });
    const res = await signIn(createFakeGoogle(), who);
    expect(res.headers.location).toBe('/');
    const row = await userByEmail(existing.email);
    expect(row).toMatchObject({ id: existing.id, googleSub: who.sub });
    expect(row?.hash).not.toBeNull();
  });

  it('review fix: linking an unverified local account clears its password and sessions', async () => {
    // Someone registered the victim's email with their own password and never verified it.
    const email = `${PREFIX}squatter-${randomUUID().slice(0, 8)}@example.com`;
    const reg = await request(testApp()).post('/api/v1/auth/register').send({
      role: 'customer',
      name: 'Squatter',
      email,
      phone: '03001234567',
      password: 'secret123',
    });
    expect(reg.status).toBe(201);
    const oldRefresh = cookieValue(reg, 'refresh_token')!;

    const res = await signIn(createFakeGoogle(), profile({ email }));
    expect(res.headers.location).toBe('/');
    const row = await userByEmail(email);
    expect(row?.hash).toBeNull();
    expect(row?.googleSub).toBeTruthy();

    // The squatter's password and session are both dead.
    const login = await request(testApp())
      .post('/api/v1/auth/login')
      .send({ email, password: 'secret123' });
    expect(login.status).toBe(401);
    const refresh = await request(testApp())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${oldRefresh}`);
    expect(refresh.status).toBe(401);
  });

  it('callback refuses an admin account (no cookies)', async () => {
    const admin = await createTestUser(PREFIX, 'admin', 'Admin User');
    const res = await signIn(createFakeGoogle(), profile({ email: admin.email }));
    expect(res.headers.location).toBe('/login?error=google_admin');
    expect(cookieValue(res, 'access_token')).toBeUndefined();
    expect((await userByEmail(admin.email))?.googleSub).toBeNull();
  });

  it('callback refuses an inactive user', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Inactive User');
    await db.update(users).set({ isActive: false }).where(eq(users.id, user.id));
    const res = await signIn(createFakeGoogle(), profile({ email: user.email }));
    expect(res.headers.location).toBe('/login?error=account_disabled');
  });

  it('password login for a Google-only user returns INVALID_CREDENTIALS', async () => {
    const who = profile();
    await signIn(createFakeGoogle(), who);
    const res = await request(testApp())
      .post('/api/v1/auth/login')
      .send({ email: who.email, password: 'anything1' });
    expect(res.status).toBe(401);
    expect(codeOf(res)).toBe('INVALID_CREDENTIALS');
  });

  it('change-password for a Google-only user returns NO_PASSWORD', async () => {
    const who = profile();
    await signIn(createFakeGoogle(), who);
    const row = await userByEmail(who.email);
    const res = await request(testApp())
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookieFor({ id: row!.id, role: 'customer' }))
      .send({ currentPassword: 'whatever1', newPassword: 'newsecret456' });
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('NO_PASSWORD');
  });

  it('users_has_credential rejects a user with neither password nor Google id', async () => {
    await expect(
      db.insert(users).values({
        name: 'Nobody',
        email: `${PREFIX}${randomUUID()}@example.com`,
        passwordHash: null,
        googleSub: null,
      }),
    ).rejects.toThrow();
  });
});
