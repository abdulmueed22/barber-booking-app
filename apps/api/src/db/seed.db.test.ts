import bcrypt from 'bcrypt';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { runDbTests } from '../test/db';
import { db, pool } from './client';
import { seedPassword } from './seed/guard';
import { runSeed, type SeedCounts } from './seed/run';

// The current time and the real demo password, so the dev database stays usable after the test.
const NOW = new Date();
const PASSWORD = seedPassword(process.env);

/** Runs the real seed against the migrated database. This resets the database. */
describe.skipIf(!runDbTests)('db:seed (real database)', () => {
  let first: SeedCounts;

  afterAll(async () => {
    await pool.end();
  });

  it('seeds the expected counts', async () => {
    first = await runSeed(db, { now: NOW, password: PASSWORD });

    const roles = await db.execute<{ role: string; count: number }>(
      sql`select role, count(*)::int as count from users group by role order by role`,
    );
    expect(Object.fromEntries(roles.rows.map((r) => [r.role, r.count]))).toEqual({
      admin: 1,
      barber: 7,
      customer: 10,
    });
    const statuses = await db.execute<{ status: string; count: number }>(
      sql`select status, count(*)::int as count from shops group by status order by status`,
    );
    expect(Object.fromEntries(statuses.rows.map((r) => [r.status, r.count]))).toEqual({
      approved: 6,
      pending: 1,
    });
    expect(first.categories).toBe(4);
    expect(first.cities).toBe(5);
    expect(first.bookings).toBeGreaterThanOrEqual(60);
    expect(first.reviews).toBeGreaterThan(0);
    expect(first.review_reports).toBe(2);
    expect(first.favourites).toBe(3);
    expect(first.notifications).toBe(4);
    expect(first.admin_logs).toBe(6);
    expect(first.document_chunks).toBe(0);
    // The Q&A PDF, waiting for `npm run chat:index` (the seed never calls Gemini).
    expect(first.kb_documents).toBe(1);
  });

  it('re-running the seed resets the data to the same counts', async () => {
    const second = await runSeed(db, { now: NOW, password: PASSWORD });
    expect(second).toEqual(first);
  });

  it('every shop has at least one staff row and seven shop_hours rows', async () => {
    const result = await db.execute<{ slug: string; staff: number; hours: number }>(sql`
      select s.slug,
        (select count(*)::int from staff st where st.shop_id = s.id) as staff,
        (select count(*)::int from shop_hours h where h.shop_id = s.id) as hours
      from shops s`);
    expect(result.rows).toHaveLength(7);
    for (const row of result.rows) {
      expect(row.staff, row.slug).toBeGreaterThanOrEqual(1);
      expect(row.hours, row.slug).toBe(7);
    }
  });

  it('every seeded shop has submitted_at', async () => {
    const result = await db.execute<{ missing: number }>(
      sql`select count(*)::int as missing from shops where submitted_at is null`,
    );
    expect(result.rows[0]?.missing).toBe(0);
  });

  it('shops.avg_rating and review_count match their non-hidden reviews', async () => {
    const result = await db.execute<{ slug: string; mismatch: boolean }>(sql`
      select s.slug,
        s.review_count <> coalesce(r.cnt, 0)
          or s.avg_rating <> coalesce(r.avg, 0) as mismatch
      from shops s
      left join (
        select shop_id, count(*)::int as cnt, round(avg(rating)::numeric, 2) as avg
        from reviews where not is_hidden group by shop_id
      ) r on r.shop_id = s.id`);
    expect(result.rows.filter((r) => r.mismatch)).toEqual([]);
    const rated = await db.execute<{ count: number }>(
      sql`select count(*)::int as count from shops where review_count > 0`,
    );
    expect(rated.rows[0]?.count).toBeGreaterThan(0);
  });

  it('no barber reply is dated after the seed time', async () => {
    const result = await db.execute<{ count: number }>(sql`
      select count(*)::int as count from reviews
      where barber_replied_at is not null and barber_replied_at > ${NOW.toISOString()}::timestamptz`);
    expect(result.rows[0]?.count).toBe(0);
  });

  it('demo users can be verified with the seed password', async () => {
    const result = await db.execute<{ email: string; password_hash: string }>(sql`
      select email, password_hash from users
      where email in ('admin@demo.com', 'barber@demo.com', 'customer@demo.com')`);
    expect(result.rows).toHaveLength(3);
    for (const row of result.rows) {
      expect(await bcrypt.compare(PASSWORD, row.password_hash), row.email).toBe(true);
    }
  });
});
