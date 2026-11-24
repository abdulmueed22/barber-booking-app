import { randomUUID } from 'node:crypto';
import type { AdminBookingList } from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../../db/client';
import { insertTestBooking, pkt } from '../../../test/bookings';
import { runDbTests } from '../../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';

const PREFIX = 'test+admin-bookings-';
const CITY = `Bookville ${randomUUID().slice(0, 8)}`;

let admin: TestUser;
let customer: TestUser;
let shop: PublicShopFixture;
const ids: Record<string, string> = {};

const list = async (query: Record<string, string>) => {
  const res = await request(testApp())
    .get('/api/v1/admin/bookings')
    .query({ shopId: shop.shop.id, ...query })
    .set('Cookie', admin.cookie);
  return res;
};
const idsOf = (res: request.Response) => (res.body as AdminBookingList).data.map((b) => b.id);

describe.skipIf(!runDbTests)('admin bookings (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Bookings Admin');
    customer = await createTestUser(PREFIX, 'customer', 'Nadia Customer');
    shop = await createPublicShop(PREFIX, { name: 'Booked Cuts', city: CITY });
    const base = {
      shopId: shop.shop.id,
      staffId: shop.ownerStaffId,
      serviceId: shop.serviceIds[0]!,
    };
    ids.early = await insertTestBooking({
      ...base,
      start: pkt('2032-06-01', '00:10'),
      customerId: customer.id,
      status: 'completed',
    });
    ids.mid = await insertTestBooking({
      ...base,
      start: pkt('2032-06-02', '23:50'),
      customerId: customer.id,
      status: 'cancelled',
      cancel: { reason: 'Sick', by: 'customer' },
    });
    ids.walkIn = await insertTestBooking({
      ...base,
      start: pkt('2032-06-03', '12:00'),
      customerId: null,
      walkInName: 'Tariq Walkin',
      status: 'confirmed',
    });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('filters by shop and sorts by start, newest first', async () => {
    const res = await list({});
    expect(res.status).toBe(200);
    expect(idsOf(res)).toEqual([ids.walkIn, ids.mid, ids.early]);
    const first = (res.body as AdminBookingList).data[0]!;
    expect(first.shop).toMatchObject({ id: shop.shop.id, timezone: 'Asia/Karachi' });
    expect(first.services).toEqual([{ name: 'Haircut', price: 800, durationMin: 30 }]);
  });

  it('filters by status', async () => {
    expect(idsOf(await list({ status: 'cancelled' }))).toEqual([ids.mid]);
  });

  it('date range is inclusive and uses Karachi days', async () => {
    expect(idsOf(await list({ from: '2032-06-01', to: '2032-06-02' }))).toEqual([
      ids.mid,
      ids.early,
    ]);
    expect(idsOf(await list({ from: '2032-06-02', to: '2032-06-02' }))).toEqual([ids.mid]);
  });

  it('q matches customer email and walk-in name; walk-ins have customer null', async () => {
    expect(idsOf(await list({ q: customer.email.toUpperCase() }))).toEqual([ids.mid, ids.early]);
    const walk = await list({ q: 'tariq' });
    expect(idsOf(walk)).toEqual([ids.walkIn]);
    expect((walk.body as AdminBookingList).data[0]).toMatchObject({
      customer: null,
      isWalkIn: true,
      walkInName: 'Tariq Walkin',
    });
  });

  it('paginates with a stable order', async () => {
    const p1 = await list({ limit: '2', page: '1' });
    const p2 = await list({ limit: '2', page: '2' });
    expect([...idsOf(p1), ...idsOf(p2)]).toEqual([ids.walkIn, ids.mid, ids.early]);
    expect((p1.body as AdminBookingList).meta).toEqual({ page: 1, limit: 2, total: 3 });
  });

  it('to before from → 400; span over 366 days → 400', async () => {
    expect((await list({ from: '2032-06-02', to: '2032-06-01' })).status).toBe(400);
    expect((await list({ from: '2031-01-01', to: '2032-06-01' })).status).toBe(400);
  });
});
