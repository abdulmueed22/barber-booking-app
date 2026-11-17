import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { pool } from '../../db/client';

/**
 * Needs a real Postgres at DATABASE_URL. CI always sets RUN_DB_TESTS=1.
 * Locally: put your database URL in .env, then run `RUN_DB_TESTS=1 npm test`.
 */
const runDbTests = process.env.RUN_DB_TESTS === '1';

describe.skipIf(!runDbTests)('GET /api/v1/health (real database)', () => {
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
