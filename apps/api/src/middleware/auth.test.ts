import type { ApiErrorBody, UserRole } from '@barber/shared';
import cookieParser from 'cookie-parser';
import express, { type RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER, signAccessToken } from '../lib/tokens';
import { authenticate, authorize, optionalAuth } from './auth';
import { errorHandler } from './errorHandler';

const USER_ID = '0b6f7c1e-1d7a-4a43-8f43-5f1d2c3b4a59';

const cookieFor = (role: UserRole) => `access_token=${signAccessToken({ id: USER_ID, role })}`;

/** A throwaway app with the middleware under test and the real error handler. */
function testApp(...chain: RequestHandler[]) {
  const app = express();
  app.use(cookieParser());
  app.get('/test', ...chain, (req, res) => {
    res.json({ user: req.user ?? null });
  });
  app.use(errorHandler);
  return app;
}

const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

describe('authenticate', () => {
  it('returns 401 UNAUTHORIZED without a cookie', async () => {
    const res = await request(testApp(authenticate)).get('/test');

    expect(res.status).toBe(401);
    expect(errorOf(res)).toEqual({ code: 'UNAUTHORIZED', message: 'Please log in' });
  });

  it('returns 401 for a malformed token', async () => {
    const res = await request(testApp(authenticate))
      .get('/test')
      .set('Cookie', 'access_token=abc.def.ghi');

    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const token = jwt.sign({ role: 'customer' }, process.env.JWT_ACCESS_SECRET!, {
      algorithm: 'HS256',
      subject: USER_ID,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
      expiresIn: -60,
    });
    const res = await request(testApp(authenticate))
      .get('/test')
      .set('Cookie', `access_token=${token}`);

    expect(res.status).toBe(401);
  });

  it('sets req.user for a valid token', async () => {
    const res = await request(testApp(authenticate))
      .get('/test')
      .set('Cookie', cookieFor('barber'));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: USER_ID, role: 'barber' } });
  });
});

describe('optionalAuth', () => {
  it('continues without a cookie', async () => {
    const res = await request(testApp(optionalAuth)).get('/test');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
  });

  it('continues with an invalid token and no req.user', async () => {
    const res = await request(testApp(optionalAuth))
      .get('/test')
      .set('Cookie', 'access_token=garbage');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('sets req.user for a valid token', async () => {
    const res = await request(testApp(optionalAuth))
      .get('/test')
      .set('Cookie', cookieFor('customer'));

    expect(res.body).toEqual({ user: { id: USER_ID, role: 'customer' } });
  });
});

describe('authorize', () => {
  it("authorize('admin') returns 403 FORBIDDEN for a customer", async () => {
    const res = await request(testApp(authenticate, authorize('admin')))
      .get('/test')
      .set('Cookie', cookieFor('customer'));

    expect(res.status).toBe(403);
    expect(errorOf(res)).toEqual({
      code: 'FORBIDDEN',
      message: 'You do not have access to this resource',
    });
  });

  it('returns 403 for a barber', async () => {
    const res = await request(testApp(authenticate, authorize('admin')))
      .get('/test')
      .set('Cookie', cookieFor('barber'));

    expect(res.status).toBe(403);
  });

  it('returns 200 for an admin', async () => {
    const res = await request(testApp(authenticate, authorize('admin')))
      .get('/test')
      .set('Cookie', cookieFor('admin'));

    expect(res.status).toBe(200);
  });

  it("authorize('barber','admin') allows both", async () => {
    const app = testApp(authenticate, authorize('barber', 'admin'));

    expect((await request(app).get('/test').set('Cookie', cookieFor('barber'))).status).toBe(200);
    expect((await request(app).get('/test').set('Cookie', cookieFor('admin'))).status).toBe(200);
    expect((await request(app).get('/test').set('Cookie', cookieFor('customer'))).status).toBe(403);
  });

  it('authorize returns 401 when authenticate did not run', async () => {
    const res = await request(testApp(authorize('admin'))).get('/test');

    expect(res.status).toBe(401);
    expect(errorOf(res).code).toBe('UNAUTHORIZED');
  });

  it('a logged-out request to an authorized route gets 401, not 403', async () => {
    const res = await request(testApp(authenticate, authorize('barber'))).get('/test');

    expect(res.status).toBe(401);
  });
});
