import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { pool } from '../../db/client';
import { runDbTests } from '../../test/db';

describe.skipIf(!runDbTests)('GET /api/v1/health (real database)', () => {
  // Open one pooled connection first: a cold TLS handshake to a remote serverless DB
  // can take close to the ping's 2 s limit, and this test checks the endpoint, not connect latency.
  beforeAll(async () => {
    await pool.query('select 1');
  });

  afterAll(async () => {
    await pool.end();
  });

  it('GET /api/v1/health returns db ok against the real database', async () => {
    const res = await request(createApp()).get('/api/v1/health');

    expect(res.body, 'Postgres at DATABASE_URL is not reachable').toEqual({
      status: 'ok',
      db: 'ok',
    });
    expect(res.status).toBe(200);
  });
});
