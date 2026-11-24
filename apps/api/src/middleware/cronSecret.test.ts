import type { ApiErrorBody } from '@barber/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './errorHandler';
import { cronSecret, secretsMatch } from './cronSecret';

const SECRET = 's'.repeat(32);

function app(secret: string | undefined) {
  const a = express();
  a.post('/job', cronSecret(secret), (_req, res) => {
    res.json({ ok: true });
  });
  a.use(errorHandler);
  return a;
}

describe('cronSecret', () => {
  it('equal secrets pass', async () => {
    expect(secretsMatch(SECRET, SECRET)).toBe(true);
    const res = await request(app(SECRET)).post('/job').set('x-cron-secret', SECRET);
    expect(res.status).toBe(200);
  });

  it('a different length is rejected without throwing', async () => {
    expect(secretsMatch('short', SECRET)).toBe(false);
    const res = await request(app(SECRET)).post('/job').set('x-cron-secret', 'short');
    expect(res.status).toBe(401);
    expect((res.body as ApiErrorBody).error.code).toBe('CRON_UNAUTHORIZED');
  });

  it('a missing header is rejected', async () => {
    expect(secretsMatch(undefined, SECRET)).toBe(false);
    const res = await request(app(SECRET)).post('/job');
    expect(res.status).toBe(401);
  });

  it('no configured secret answers 503 JOBS_DISABLED', async () => {
    const res = await request(app(undefined)).post('/job').set('x-cron-secret', SECRET);
    expect(res.status).toBe(503);
    expect((res.body as ApiErrorBody).error.code).toBe('JOBS_DISABLED');
  });
});
