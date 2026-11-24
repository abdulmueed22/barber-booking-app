import { randomUUID } from 'node:crypto';
import type { ApiErrorBody } from '@barber/shared';
import { and, eq, isNull, like, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { db, pool } from '../../db/client';
import { passwordResetTokens, refreshTokens, users } from '../../db/schema';
import { MemoryEmailSender, type EmailSender } from '../../lib/email';
import { hashToken } from '../../lib/tokens';
import { runDbTests } from '../../test/db';
import type { ResetLink } from './reset-link';

const EMAIL_PREFIX = 'test+reset-';
const PASSWORD = 'secret123';
const NEW_PASSWORD = 'brandnew456';
const FORGOT_MESSAGE = 'If an account exists for this email, we sent a reset link.';

/** A fresh app that records delivered links instead of logging them. */
function appWithOutbox() {
  const outbox: ResetLink[] = [];
  const app = createApp({
    pingDb: () => Promise.resolve(),
    deliverResetLink: (link) => {
      outbox.push(link);
      return Promise.resolve();
    },
  });
  return { app, outbox };
}

const newEmail = () => `${EMAIL_PREFIX}${randomUUID()}@example.com`;
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const tokenOf = (link: ResetLink) => new URL(link.url).searchParams.get('token')!;

/** The refresh_token value from a response's Set-Cookie header. */
function refreshOf(res: { headers: Record<string, unknown> }): string {
  const raw = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  const cookie = raw.find((c) => c.startsWith('refresh_token='));
  return decodeURIComponent(cookie?.slice('refresh_token='.length).split(';')[0] ?? '');
}

async function registerUser() {
  const email = newEmail();
  const res = await request(createApp({ pingDb: () => Promise.resolve() }))
    .post('/api/v1/auth/register')
    .send({
      role: 'customer',
      name: 'Reset User',
      email,
      phone: '03001234567',
      password: PASSWORD,
    });
  expect(res.status).toBe(201);
  return { email, userId: (res.body as { user: { id: string } }).user.id };
}

async function requestLink(email: string) {
  const { app, outbox } = appWithOutbox();
  const res = await request(app).post('/api/v1/auth/forgot-password').send({ email });
  return { res, outbox };
}

const reset = (token: string, password = NEW_PASSWORD) =>
  request(createApp({ pingDb: () => Promise.resolve() }))
    .post('/api/v1/auth/reset-password')
    .send({ token, password });

const login = (email: string, password: string) =>
  request(createApp({ pingDb: () => Promise.resolve() }))
    .post('/api/v1/auth/login')
    .send({ email, password });

describe.skipIf(!runDbTests)('password reset (real database)', () => {
  afterAll(async () => {
    await db.delete(users).where(like(users.email, `${EMAIL_PREFIX}%`));
    await pool.end();
  });

  it('forgot returns 202 and delivers a link for an active user', async () => {
    const { email } = await registerUser();
    const { res, outbox } = await requestLink(email);

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: FORGOT_MESSAGE });
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.to).toBe(email);
    expect(outbox[0]?.url).toMatch(/^http:\/\/localhost:3000\/reset-password\?token=[\w-]{43}$/);
  });

  it('forgot emails the reset link through an injected MemoryEmailSender', async () => {
    const { email } = await registerUser();
    const sender = new MemoryEmailSender();
    const app = createApp({ pingDb: () => Promise.resolve(), emailSender: sender });

    const res = await request(app).post('/api/v1/auth/forgot-password').send({ email });

    expect(res.status).toBe(202);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(email);
    expect(sender.sent[0]?.text).toMatch(/\/reset-password\?token=[\w-]{43}/);
  });

  it('forgot does not wait for a sender that never resolves', async () => {
    const { email } = await registerUser();
    const hanging: EmailSender = { send: () => new Promise<void>(() => {}) };
    const app = createApp({ pingDb: () => Promise.resolve(), emailSender: hanging });

    const res = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .timeout(5_000);

    expect(res.status).toBe(202);
  });

  it('forgot returns the same 202 for an unknown email and delivers nothing', async () => {
    const { res, outbox } = await requestLink(newEmail());

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: FORGOT_MESSAGE });
    expect(outbox).toHaveLength(0);
  });

  it('forgot delivers nothing for an inactive user', async () => {
    const { email, userId } = await registerUser();
    await db.update(users).set({ isActive: false }).where(eq(users.id, userId));

    const { res, outbox } = await requestLink(email);

    expect(res.status).toBe(202);
    expect(outbox).toHaveLength(0);
  });

  it('a second forgot invalidates the first link', async () => {
    const { email } = await registerUser();
    const first = tokenOf((await requestLink(email)).outbox[0]!);
    const second = tokenOf((await requestLink(email)).outbox[0]!);

    expect((await reset(first)).status).toBe(400);
    expect((await reset(second)).status).toBe(200);
  });

  it('reset with a valid token updates the password and login works with the new one', async () => {
    const { email } = await registerUser();
    const token = tokenOf((await requestLink(email)).outbox[0]!);

    const res = await reset(token);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Password updated. Please log in.' });
    const cleared = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
    expect(cleared.some((c) => c.startsWith('refresh_token=;'))).toBe(true);
    expect((await login(email, PASSWORD)).status).toBe(401);
    expect((await login(email, NEW_PASSWORD)).status).toBe(200);
  });

  it('reset revokes all refresh tokens', async () => {
    const { email, userId } = await registerUser();
    await login(email, PASSWORD);
    const token = tokenOf((await requestLink(email)).outbox[0]!);

    await reset(token);

    const active = await db
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    expect(active).toHaveLength(0);
  });

  it('rotated refresh token within 30 s returns 401 after password reset', async () => {
    const { email } = await registerUser();
    const session = await login(email, PASSWORD);
    const oldRefresh = refreshOf(session);
    const rotated = await request(createApp({ pingDb: () => Promise.resolve() }))
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${oldRefresh}`);
    expect(rotated.status).toBe(200);
    const token = tokenOf((await requestLink(email)).outbox[0]!);
    await reset(token);

    const res = await request(createApp({ pingDb: () => Promise.resolve() }))
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${oldRefresh}`);

    expect(res.status).toBe(401);
  });

  it('reset updates users.updated_at', async () => {
    const { email, userId } = await registerUser();
    await db
      .update(users)
      .set({ updatedAt: sql`now() - interval '1 day'` })
      .where(eq(users.id, userId));
    const token = tokenOf((await requestLink(email)).outbox[0]!);

    await reset(token);

    const [row] = await db
      .select({ updatedAt: users.updatedAt })
      .from(users)
      .where(eq(users.id, userId));
    expect(Date.now() - row!.updatedAt.getTime()).toBeLessThan(60 * 60_000);
  });

  it('reset twice with the same token returns 400 RESET_TOKEN_INVALID', async () => {
    const { email } = await registerUser();
    const token = tokenOf((await requestLink(email)).outbox[0]!);
    expect((await reset(token)).status).toBe(200);

    const again = await reset(token, 'another789x');

    expect(again.status).toBe(400);
    expect(errorOf(again)).toEqual({
      code: 'RESET_TOKEN_INVALID',
      message: 'This reset link is invalid or has expired',
    });
  });

  it('expired token returns 400', async () => {
    const { email } = await registerUser();
    const token = tokenOf((await requestLink(email)).outbox[0]!);
    await db
      .update(passwordResetTokens)
      .set({ expiresAt: sql`now() - interval '1 minute'` })
      .where(eq(passwordResetTokens.tokenHash, hashToken(token)));

    const res = await reset(token);

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('RESET_TOKEN_INVALID');
  });

  it('link expires 30 minutes after it is requested', async () => {
    const { email } = await registerUser();
    const token = tokenOf((await requestLink(email)).outbox[0]!);
    const [row] = await db
      .select({
        expiresAt: passwordResetTokens.expiresAt,
        createdAt: passwordResetTokens.createdAt,
      })
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, hashToken(token)));

    const minutes = (row!.expiresAt.getTime() - row!.createdAt.getTime()) / 60_000;
    expect(minutes).toBeGreaterThan(29.5);
    expect(minutes).toBeLessThan(30.5);
  });

  it('weak new password returns 400 VALIDATION_ERROR', async () => {
    const { email } = await registerUser();
    const token = tokenOf((await requestLink(email)).outbox[0]!);

    const res = await reset(token, 'short');

    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    // The link is still usable after a validation error.
    expect((await reset(token)).status).toBe(200);
  });

  it('stored token is a hash, not the raw token', async () => {
    const { email, userId } = await registerUser();
    const token = tokenOf((await requestLink(email)).outbox[0]!);

    const rows = await db
      .select({ tokenHash: passwordResetTokens.tokenHash })
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, userId));
    expect(rows.map((r) => r.tokenHash)).not.toContain(token);
    expect(rows.map((r) => r.tokenHash)).toContain(hashToken(token));
  });
});
