import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { runDbTests } from '../test/db';
import { db, pool } from './client';

describe.skipIf(!runDbTests)('database extensions (real database)', () => {
  afterAll(async () => {
    await pool.end();
  });

  it('creates the pgcrypto, btree_gist, pg_trgm and vector extensions', async () => {
    const result = await db.execute<{ extname: string }>(
      sql`select extname from pg_extension order by extname`,
    );
    const names = result.rows.map((row) => row.extname);
    expect(names).toEqual(expect.arrayContaining(['btree_gist', 'pg_trgm', 'pgcrypto', 'vector']));
  });

  it('gen_random_uuid() returns a uuid', async () => {
    const result = await db.execute<{ id: string }>(sql`select gen_random_uuid()::text as id`);
    expect(result.rows[0]?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});
