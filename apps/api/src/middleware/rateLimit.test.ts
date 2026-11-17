import type { ApiErrorBody } from '@barber/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';

const app = () => createApp({ pingDb: () => Promise.resolve() });
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;

/** Empty bodies fail validation (400) before any DB call, but still count toward the limit. */
async function hit(target: ReturnType<typeof app>, path: string, ip = '203.0.113.7') {
  return request(target).post(path).set('X-Forwarded-For', ip).send({});
}

describe('auth rate limits', () => {
  it('11th POST /auth/login in a minute returns 429 RATE_LIMITED with Retry-After', async () => {
    const target = app();
    for (let i = 0; i < 10; i += 1) {
      expect((await hit(target, '/api/v1/auth/login')).status).toBe(400);
    }

    const res = await hit(target, '/api/v1/auth/login');

    expect(res.status).toBe(429);
    expect(errorOf(res)).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many attempts. Try again in a minute.',
    });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(res.headers['ratelimit']).toBeDefined();
  });

  it('a different client IP is not limited', async () => {
    const target = app();
    for (let i = 0; i < 11; i += 1) await hit(target, '/api/v1/auth/login', '203.0.113.8');

    const res = await hit(target, '/api/v1/auth/login', '198.51.100.9');

    expect(res.status).toBe(400);
  });

  it('register has its own counter', async () => {
    const target = app();
    for (let i = 0; i < 11; i += 1) await hit(target, '/api/v1/auth/login');

    const res = await hit(target, '/api/v1/auth/register');

    expect(res.status).toBe(400);
  });

  it('11th POST /auth/register in a minute returns 429', async () => {
    const target = app();
    for (let i = 0; i < 10; i += 1) await hit(target, '/api/v1/auth/register');

    expect((await hit(target, '/api/v1/auth/register')).status).toBe(429);
  });

  it('6th forgot-password in 15 minutes returns 429', async () => {
    const target = app();
    for (let i = 0; i < 5; i += 1) {
      expect((await hit(target, '/api/v1/auth/forgot-password')).status).toBe(400);
    }

    expect((await hit(target, '/api/v1/auth/forgot-password')).status).toBe(429);
  });
});
