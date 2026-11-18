import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { runDbTests } from '../../test/db';
import { searchShops } from './public-repository';

/**
 * NFR-06: search answers in < 500 ms with 5,000 approved shops. Opt-in (`PERF=1`), because
 * inserting 5,000 shops into the shared dev database takes a while.
 */
const runPerf = runDbTests && process.env.PERF === '1';
const TAG = `perf${randomUUID().slice(0, 8)}`;

describe.skipIf(!runPerf)('search performance (real database, PERF=1)', () => {
  beforeAll(async () => {
    await db.execute(sql`
      INSERT INTO users (name, email, password_hash, role)
      SELECT 'Perf Owner ' || g, ${TAG} || '-' || g || '@example.com', 'x', 'barber'
      FROM generate_series(1, 5000) g`);
    await db.execute(sql`
      INSERT INTO shops (owner_id, name, slug, city, area, lat, lng, status, avg_rating, review_count)
      SELECT u.id, 'Perf Cuts ' || row_number() OVER (), ${TAG} || '-' || row_number() OVER (),
        (ARRAY['Lahore','Karachi','Islamabad'])[1 + (row_number() OVER () % 3)], 'Area',
        31 + random(), 74 + random(), 'approved', round((random() * 5)::numeric, 2), 3
      FROM users u WHERE u.email LIKE ${`${TAG}-%`}`);
    await db.execute(sql`
      INSERT INTO shop_hours (shop_id, weekday, opens_at, closes_at, is_closed)
      SELECT s.id, d, '09:00', '21:00', false
      FROM shops s CROSS JOIN generate_series(0, 6) d WHERE s.slug LIKE ${`${TAG}-%`}`);
    await db.execute(sql`
      INSERT INTO staff (shop_id, name) SELECT s.id, 'Owner' FROM shops s WHERE s.slug LIKE ${`${TAG}-%`}`);
    await db.execute(sql`
      INSERT INTO services (shop_id, name, duration_min, price, category_id)
      SELECT s.id, 'Haircut', 30, 500 + (random() * 1500)::int, (SELECT id FROM categories ORDER BY sort_order LIMIT 1)
      FROM shops s WHERE s.slug LIKE ${`${TAG}-%`}`);
    await db.execute(sql`
      INSERT INTO staff_services (staff_id, service_id)
      SELECT st.id, sv.id FROM staff st JOIN services sv ON sv.shop_id = st.shop_id
      JOIN shops s ON s.id = st.shop_id WHERE s.slug LIKE ${`${TAG}-%`}`);
    await db.execute(sql`ANALYZE shops`);
  }, 600_000);

  afterAll(async () => {
    await db.execute(sql`DELETE FROM shops WHERE slug LIKE ${`${TAG}-%`}`);
    await db.execute(sql`DELETE FROM users WHERE email LIKE ${`${TAG}-%`}`);
    await pool.end();
  }, 600_000);

  it('combined query answers in under 500 ms', async () => {
    const query = { q: 'cuts', openNow: true, minRating: 3, page: 1, limit: 12 };
    await searchShops(db, query); // warm up the connection and plan cache
    const started = performance.now();
    await searchShops(db, query);
    expect(performance.now() - started).toBeLessThan(500);
  });
});
