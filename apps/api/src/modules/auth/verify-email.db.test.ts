import { randomUUID } from 'node:crypto';
import type { ApiErrorBody } from '@barber/shared';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { db, pool } from '../../db/client';
import { emailVerificationTokens, users } from '../../db/schema';
import { MemoryEmailSender } from '../../lib/email';
import { hashToken } from '../../lib/tokens';
import { runDbTests } from '../../test/db';
import { cookieFor, createTestUser, deleteTestUsers } from '../../test/users';

const PREFIX = 'test+verify-';

function appWithSender() {
  const sender = new MemoryEmailSender();
  return { app: createApp({ pingDb: () => Promise.resolve(), emailSender: sender }), sender };
}

const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

/** The token in the newest verification email. */
function tokenFrom(sender: MemoryEmailSender): string {
  const text = sender.sent.at(-1)?.text ?? '';
  const match = /\/verify-email\?token=([\w-]+)/.exec(text);
  if (!match?.[1]) throw new Error('No verification link in the email');
  return match[1];
}

async function isVerified(userId: string): Promise<boolean> {
  const [row] = await db.select({ v: users.emailVerified }).from(users).where(eq(users.id, userId));
  return row?.v ?? false;
}

async function registerUser() {
  const { app, sender } = appWithSender();
  const email = `${PREFIX}${randomUUID()}@example.com`;
  const res = await request(app).post('/api/v1/auth/register').send({
    role: 'customer',
    name: 'Verify User',
    email,
    phone: '03001234567',
    password: 'secret123',
  });
  expect(res.status).toBe(201);
  const user = (res.body as { user: { id: string; emailVerified: boolean } }).user;
  return { email, user, sender };
}

const verify = (token: string) =>
  request(createApp({ pingDb: () => Promise.resolve() }))
    .post('/api/v1/auth/verify-email')
    .send({ token });

describe.skipIf(!runDbTests)('email verification (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('register sends a verify email', async () => {
    const { email, user, sender } = await registerUser();

    expect(user.emailVerified).toBe(false);
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe(email);
    expect(sender.sent[0]?.subject).toMatch(/verify/i);
    expect(tokenFrom(sender)).toMatch(/^[\w-]{43}$/);
  });

  it('verify with valid token sets email_verified', async () => {
    const { user, sender } = await registerUser();

    const res = await verify(tokenFrom(sender));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Email verified' });
    expect(await isVerified(user.id)).toBe(true);
  });

  it('token is single use', async () => {
    const { sender } = await registerUser();
    const token = tokenFrom(sender);
    expect((await verify(token)).status).toBe(200);

    const again = await verify(token);

    expect(again.status).toBe(400);
    expect(errorOf(again).code).toBe('VERIFY_TOKEN_INVALID');
  });

  it('expired token → 400', async () => {
    const { user, sender } = await registerUser();
    const token = tokenFrom(sender);
    await db
      .update(emailVerificationTokens)
      .set({ expiresAt: sql`now() - interval '1 minute'` })
      .where(eq(emailVerificationTokens.tokenHash, hashToken(token)));

    const res = await verify(token);

    expect(res.status).toBe(400);
    expect(errorOf(res)).toEqual({
      code: 'VERIFY_TOKEN_INVALID',
      message: 'This verification link is invalid or has expired',
    });
    expect(await isVerified(user.id)).toBe(false);
  });

  it('unknown token → 400', async () => {
    const res = await verify('x'.repeat(43));
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VERIFY_TOKEN_INVALID');
  });

  it('empty token → 400 VALIDATION_ERROR', async () => {
    const res = await verify('');
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
  });

  it('resend → 202 and old token stops working', async () => {
    const { sender: first } = await registerUser();
    const oldToken = tokenFrom(first);
    const [row] = await db
      .select({ userId: emailVerificationTokens.userId })
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.tokenHash, hashToken(oldToken)));
    const userId = row!.userId;
    const { app, sender } = appWithSender();
    const cookie = cookieFor({ id: userId, role: 'customer' });

    const res = await request(app).post('/api/v1/auth/resend-verification').set('Cookie', cookie);

    expect(res.status).toBe(202);
    expect(sender.sent).toHaveLength(1);
    expect((await verify(oldToken)).status).toBe(400);
    expect((await verify(tokenFrom(sender))).status).toBe(200);
    expect(await isVerified(userId)).toBe(true);
  });

  it('resend when verified → 409', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Verified');
    const { app, sender } = appWithSender();

    const res = await request(app)
      .post('/api/v1/auth/resend-verification')
      .set('Cookie', user.cookie);

    expect(res.status).toBe(409);
    expect(errorOf(res).code).toBe('ALREADY_VERIFIED');
    expect(sender.sent).toHaveLength(0);
  });

  it('resend without session → 401', async () => {
    const { app } = appWithSender();
    const res = await request(app).post('/api/v1/auth/resend-verification');
    expect(res.status).toBe(401);
  });

  it('resend over 3/hour → 429', async () => {
    const user = await createTestUser(PREFIX, 'customer', 'Spammer', { emailVerified: false });
    const { app, sender } = appWithSender();
    const send = () =>
      request(app).post('/api/v1/auth/resend-verification').set('Cookie', user.cookie);

    for (let i = 0; i < 3; i += 1) expect((await send()).status).toBe(202);
    const blocked = await send();

    expect(blocked.status).toBe(429);
    expect(errorOf(blocked).code).toBe('RATE_LIMITED');
    expect(sender.sent).toHaveLength(3);
  });
});
