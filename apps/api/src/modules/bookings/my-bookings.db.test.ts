import { randomUUID } from 'node:crypto';
import type { BookingStatus, BookingSummary, Paginated } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookingServices, bookings } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+mybookings-';
const TZ = 'Asia/Karachi';
const NOW = fromZonedTime('2030-01-10T12:00:00', TZ);
const at = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, TZ);

const list = (user: TestUser, query: Record<string, string | number> = {}) =>
  request(testApp({ now: () => NOW }))
    .get('/api/v1/bookings/me')
    .query(query)
    .set('Cookie', user.cookie);

let shop: PublicShopFixture;
let customer: TestUser;
let other: TestUser;

async function insert(user: TestUser, startsAt: Date, status: BookingStatus): Promise<string> {
  const [row] = await db
    .insert(bookings)
    .values({
      customerId: user.id,
      shopId: shop.shop.id,
      staffId: shop.ownerStaffId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + 30 * 60_000),
      status,
      totalPrice: 800,
    })
    .returning({ id: bookings.id });
  await db.insert(bookingServices).values({
    bookingId: row!.id,
    serviceId: shop.serviceIds[0]!,
    serviceName: 'Haircut',
    priceAtBooking: 800,
    durationAtBooking: 30,
  });
  return row!.id;
}

const ids: Record<string, string> = {};

describe.skipIf(!runDbTests)('GET /bookings/me (real database)', () => {
  beforeAll(async () => {
    customer = await createTestUser(PREFIX, 'customer', 'List Customer');
    other = await createTestUser(PREFIX, 'customer', 'Other Customer');
    shop = await createPublicShop(PREFIX, {
      name: 'List Cuts',
      city: `Listcity ${randomUUID().slice(0, 8)}`,
    });
    // Upcoming: confirmed in 1 h 30 (inside the 2 h window), pending tomorrow, confirmed in 3 days.
    ids.soon = await insert(customer, at('2030-01-10', '13:30'), 'confirmed');
    ids.tomorrow = await insert(customer, at('2030-01-11', '11:00'), 'pending');
    ids.later = await insert(customer, at('2030-01-13', '11:00'), 'confirmed');
    // Past: completed, cancelled in the future, no-show, a pending one whose time passed.
    ids.completed = await insert(customer, at('2030-01-08', '11:00'), 'completed');
    ids.cancelled = await insert(customer, at('2030-01-15', '11:00'), 'cancelled');
    ids.noShow = await insert(customer, at('2030-01-05', '11:00'), 'no_show');
    ids.passedPending = await insert(customer, at('2030-01-09', '11:00'), 'pending');
    ids.others = await insert(other, at('2030-01-12', '11:00'), 'confirmed');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('upcoming lists active future bookings ascending', async () => {
    const res = await list(customer);
    expect(res.status).toBe(200);
    const body = res.body as Paginated<BookingSummary>;
    expect(body.data.map((b) => b.id)).toEqual([ids.soon, ids.tomorrow, ids.later]);
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 3 });
    expect(body.data[0]).toMatchObject({
      status: 'confirmed',
      totalPrice: 800,
      shop: { id: shop.shop.id, slug: shop.shop.slug, timezone: TZ },
      services: [{ serviceId: shop.serviceIds[0], name: 'Haircut', price: 800, durationMin: 30 }],
    });
    expect(body.data[0]).not.toHaveProperty('note');
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('past lists cancelled, completed, no-show and passed pending bookings descending', async () => {
    const body = (await list(customer, { tab: 'past' })).body as Paginated<BookingSummary>;
    expect(body.data.map((b) => b.id)).toEqual([
      ids.cancelled,
      ids.passedPending,
      ids.completed,
      ids.noShow,
    ]);
    expect(body.data.every((b) => !b.canCancel && !b.canReschedule)).toBe(true);
  });

  it('paginates', async () => {
    const first = (await list(customer, { tab: 'past', limit: 2 }))
      .body as Paginated<BookingSummary>;
    const second = (await list(customer, { tab: 'past', limit: 2, page: 2 }))
      .body as Paginated<BookingSummary>;
    expect(first.data.map((b) => b.id)).toEqual([ids.cancelled, ids.passedPending]);
    expect(second.data.map((b) => b.id)).toEqual([ids.completed, ids.noShow]);
    expect(second.meta.total).toBe(4);
  });

  it("never shows another customer's bookings", async () => {
    const body = (await list(other)).body as Paginated<BookingSummary>;
    expect(body.data.map((b) => b.id)).toEqual([ids.others]);
  });

  it('canCancel is false inside 2 hours', async () => {
    const body = (await list(customer)).body as Paginated<BookingSummary>;
    const byId = Object.fromEntries(body.data.map((b) => [b.id, b]));
    expect(byId[ids.soon!]).toMatchObject({ canCancel: false, canReschedule: false });
    expect(byId[ids.tomorrow!]).toMatchObject({ canCancel: true, canReschedule: true });
  });

  it('400 for a bad tab or limit', async () => {
    expect((await list(customer, { tab: 'all' })).status).toBe(400);
    expect((await list(customer, { limit: 51 })).status).toBe(400);
  });
});
