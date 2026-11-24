import { randomUUID } from 'node:crypto';
import type { AdminStats } from '@barber/shared';
import { and, count, eq, isNotNull, isNull } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../../db/client';
import { shops, users } from '../../../db/schema';
import { insertTestBooking, pkt } from '../../../test/bookings';
import { runDbTests } from '../../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';
import { statsWindow } from './service';

const PREFIX = 'test+admin-stats-';
const CITY = `Statsville ${randomUUID().slice(0, 8)}`;
/** A clock far from other tests' bookings, so this month's numbers are only ours. */
const NOW = pkt('2033-03-15', '12:00');

let admin: TestUser;
let shop: PublicShopFixture;

const getStats = async (range = '30d'): Promise<AdminStats> => {
  const res = await request(testApp({ now: () => NOW }))
    .get(`/api/v1/admin/stats?range=${range}`)
    .set('Cookie', admin.cookie);
  expect(res.status).toBe(200);
  return res.body as AdminStats;
};

describe.skipIf(!runDbTests)('admin stats (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Stats Admin');
    shop = await createPublicShop(PREFIX, {
      name: 'Top Of The Charts',
      city: CITY,
      avgRating: 5,
      reviewCount: 9999,
    });
    await createPublicShop(PREFIX, {
      name: 'Hidden Champion',
      city: CITY,
      status: 'suspended',
      avgRating: 5,
      reviewCount: 99999,
    });
    const base = {
      shopId: shop.shop.id,
      staffId: shop.ownerStaffId,
      serviceId: shop.serviceIds[0]!,
    };
    // Today (15 Mar, Karachi): 2 live (one at 23:30), 1 cancelled. Tomorrow 00:10 is not today.
    await insertTestBooking({ ...base, start: pkt('2033-03-15', '10:00'), status: 'completed' });
    await insertTestBooking({ ...base, start: pkt('2033-03-15', '23:30'), status: 'confirmed' });
    await insertTestBooking({
      ...base,
      start: pkt('2033-03-15', '15:00'),
      status: 'cancelled',
      cancel: { reason: 'Busy', by: 'customer' },
    });
    await insertTestBooking({ ...base, start: pkt('2033-03-16', '00:10'), status: 'confirmed' });
    // Earlier this month, and last month.
    await insertTestBooking({ ...base, start: pkt('2033-03-01', '09:00'), status: 'no_show' });
    await insertTestBooking({ ...base, start: pkt('2033-02-20', '09:00'), status: 'completed' });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('user counts by role and inactive match the database', async () => {
    const s = await getStats();
    const [all] = await db.select({ n: count() }).from(users);
    const [barbers] = await db.select({ n: count() }).from(users).where(eq(users.role, 'barber'));
    const [inactive] = await db.select({ n: count() }).from(users).where(eq(users.isActive, false));
    expect(s.users.total).toBe(all!.n);
    expect(s.users.barbers).toBe(barbers!.n);
    expect(s.users.inactive).toBe(inactive!.n);
    expect(s.users.customers + s.users.barbers + s.users.admins).toBe(s.users.total);
    expect(s.users.newThisMonth).toBe(0); // nobody is created in March 2033
  });

  it('shop counts by status with drafts separate', async () => {
    const s = await getStats();
    const [pending] = await db
      .select({ n: count() })
      .from(shops)
      .where(and(eq(shops.status, 'pending'), isNotNull(shops.submittedAt)));
    const [drafts] = await db
      .select({ n: count() })
      .from(shops)
      .where(and(eq(shops.status, 'pending'), isNull(shops.submittedAt)));
    expect(s.shops.pending).toBe(pending!.n);
    expect(s.shops.drafts).toBe(drafts!.n);
  });

  it('today and this month use Asia/Karachi boundaries and exclude cancelled (23:30 PKT case)', async () => {
    const s = await getStats();
    expect(s.bookings.today).toBe(2);
    expect(s.bookings.thisMonth).toBe(4);
    expect(s.bookings.upcoming).toBeGreaterThanOrEqual(2);
  });

  it('series has 30 / 90 / 12 points with zeros, cancelled counted apart', async () => {
    const d30 = await getStats('30d');
    expect(d30.series.bucket).toBe('day');
    expect(d30.series.points).toHaveLength(30);
    expect(d30.series.points.at(-1)).toEqual({ date: '2033-03-15', bookings: 2, cancelled: 1 });
    expect(d30.series.points.find((p) => p.date === '2033-03-01')).toEqual({
      date: '2033-03-01',
      bookings: 1,
      cancelled: 0,
    });
    expect(d30.series.points.find((p) => p.date === '2033-03-10')?.bookings).toBe(0);
    expect(d30.series.points[0]?.date).toBe('2033-02-14');

    expect((await getStats('90d')).series.points).toHaveLength(90);

    const m12 = await getStats('12m');
    expect(m12.series.bucket).toBe('month');
    expect(m12.series.points).toHaveLength(12);
    expect(m12.series.points.at(-1)).toEqual({ date: '2033-03', bookings: 4, cancelled: 1 });
    expect(m12.series.points.at(-2)).toEqual({ date: '2033-02', bookings: 1, cancelled: 0 });
    expect(m12.series.points[0]?.date).toBe('2032-04');
  });

  it('top shops: max 5, best first, non-public shops excluded', async () => {
    const s = await getStats();
    expect(s.topShops.length).toBeLessThanOrEqual(5);
    expect(s.topShops[0]).toMatchObject({ id: shop.shop.id, bookingsThisMonth: 4 });
    expect(s.topShops.map((t) => t.name)).not.toContain('Hidden Champion');
  });

  it('rejects range=7d (400)', async () => {
    const res = await request(testApp())
      .get('/api/v1/admin/stats?range=7d')
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(400);
  });

  it('statsWindow rolls over the year', () => {
    const w = statsWindow(pkt('2033-12-31', '23:59'));
    expect(w.monthStart.toISOString()).toBe(pkt('2033-12-01', '00:00').toISOString());
    expect(w.nextMonthStart.toISOString()).toBe(pkt('2034-01-01', '00:00').toISOString());
  });
});
