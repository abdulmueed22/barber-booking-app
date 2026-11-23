import { randomUUID } from 'node:crypto';
import type { BarberDashboard, BookingStatus } from '@barber/shared';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+dashboard-';
const CITY = `Dashboard ${randomUUID().slice(0, 8)}`;
// Wednesday 2030-01-09, noon in Karachi. The week runs Mon 7 to Sun 13 January.
const WED = '2030-01-09';
const NOW = pkt(WED, '12:00');

const dashboard = async (user: TestUser, now: Date = NOW) => {
  const res = await request(testApp({ now: () => now }))
    .get('/api/v1/barber/dashboard')
    .set('Cookie', user.cookie);
  expect(res.status).toBe(200);
  return res.body as BarberDashboard;
};

let shop: PublicShopFixture;
let other: PublicShopFixture;
let pendingShop: PublicShopFixture;
let customer: TestUser;
const ids: Record<string, string> = {};

/** Independent count straight from SQL, using Postgres' own time zone conversion. */
async function rawCount(where: ReturnType<typeof sql>): Promise<number> {
  const result = await db.execute<{ n: string }>(
    sql`select count(*) as n from bookings where shop_id = ${shop.shop.id} and ${where}`,
  );
  return Number(result.rows[0]!.n);
}
const localDate = sql`(starts_at at time zone 'Asia/Karachi')::date`;

describe.skipIf(!runDbTests)('GET /barber/dashboard (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, {
      name: 'Dash Cuts',
      city: CITY,
      avgRating: 4.5,
      reviewCount: 12,
    });
    other = await createPublicShop(PREFIX, { name: 'Other Dash', city: CITY });
    pendingShop = await createPublicShop(PREFIX, {
      name: 'Pending Dash',
      city: CITY,
      status: 'pending',
    });
    customer = await createTestUser(PREFIX, 'customer', 'Dash Customer');

    const add = (key: string, date: string, hhmm: string, status: BookingStatus, walkIn = false) =>
      insertTestBooking({
        shopId: shop.shop.id,
        staffId: shop.ownerStaffId,
        serviceId: shop.serviceIds[0]!,
        start: pkt(date, hhmm),
        status,
        customerId: walkIn ? null : customer.id,
        walkInName: walkIn ? 'Walk-in Wed' : null,
      }).then((id) => {
        ids[key] = id;
      });

    await add('wedDone', WED, '10:00', 'completed');
    await add('wedNow', WED, '11:45', 'confirmed'); // in progress at noon
    await add('wedPending', WED, '14:00', 'pending');
    await add('wedCancelled', WED, '15:00', 'cancelled');
    await add('wedWalkIn', WED, '16:00', 'confirmed', true);
    await add('tueDone', '2030-01-08', '10:00', 'completed');
    await add('monCancelled', '2030-01-07', '10:00', 'cancelled');
    await add('sunLate', '2030-01-13', '23:30', 'confirmed'); // still this week locally
    await add('nextMonEarly', '2030-01-14', '00:30', 'pending'); // Sunday in UTC, next week locally
    await add('nextMonPending', '2030-01-14', '10:00', 'pending');
    await add('lastSunLate', '2030-01-06', '23:30', 'completed'); // last week
    await insertTestBooking({
      shopId: other.shop.id,
      staffId: other.ownerStaffId,
      serviceId: other.serviceIds[0]!,
      start: pkt(WED, '13:00'),
      status: 'pending',
      customerId: customer.id,
    });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('numbers match the database', async () => {
    const d = await dashboard(shop.user);
    const expected = {
      today: await rawCount(sql`${localDate} = ${WED}::date and status <> 'cancelled'`),
      pendingRequests: await rawCount(sql`status = 'pending' and starts_at >= ${NOW}`),
      thisWeek: await rawCount(
        sql`${localDate} between '2030-01-07'::date and '2030-01-13'::date and status <> 'cancelled'`,
      ),
    };
    expect(expected).toEqual({ today: 4, pendingRequests: 3, thisWeek: 6 });
    expect(d.counts).toEqual(expected);
  });

  it('today lists the day in order and excludes cancelled', async () => {
    const d = await dashboard(shop.user);
    expect(d).toMatchObject({ timezone: 'Asia/Karachi', today: WED, shopStatus: 'approved' });
    expect(d.todayBookings.map((b) => b.id)).toEqual([
      ids.wedDone,
      ids.wedNow,
      ids.wedPending,
      ids.wedWalkIn,
    ]);
  });

  it('nextCustomer is the in-progress booking', async () => {
    const d = await dashboard(shop.user);
    expect(d.nextCustomer?.id).toBe(ids.wedNow);
    expect(d.nextCustomer?.actions).toEqual(['complete', 'no_show']);
  });

  it('nextCustomer moves on once the booking has ended', async () => {
    const d = await dashboard(shop.user, pkt(WED, '12:15'));
    expect(d.nextCustomer?.id).toBe(ids.wedPending);
  });

  it('this week starts Monday in the shop zone', async () => {
    // Sunday 23:45 in Karachi is still this week; the 00:30 Monday booking is next week.
    const d = await dashboard(shop.user, pkt('2030-01-13', '23:45'));
    expect(d.today).toBe('2030-01-13');
    expect(d.counts.thisWeek).toBe(6);
    expect(d.todayBookings.map((b) => b.id)).toEqual([ids.sunLate]);
  });

  it('rating mirrors the shop columns', async () => {
    expect((await dashboard(shop.user)).rating).toEqual({ average: 4.5, count: 12 });
  });

  it('a pending shop returns zeros', async () => {
    const d = await dashboard(pendingShop.user);
    expect(d).toMatchObject({
      shopStatus: 'pending',
      todayBookings: [],
      nextCustomer: null,
      counts: { today: 0, pendingRequests: 0, thisWeek: 0 },
      rating: { average: 0, count: 0 },
    });
  });

  it("never returns another shop's bookings", async () => {
    const d = await dashboard(other.user);
    expect(d.counts).toEqual({ today: 1, pendingRequests: 1, thisWeek: 1 });
    expect(JSON.stringify(d)).not.toContain(ids.wedNow!);
  });
});
