import type { ApiErrorBody, ShopHoursDay, TimeOffItem } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings, shopHours, staff, timeOff } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createShopFor, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+avail-';
const HOUR = 60 * 60 * 1000;
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const iso = (offsetHours: number) => new Date(Date.now() + offsetHours * HOUR).toISOString();

const week = (): ShopHoursDay[] =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
    weekday === 5
      ? { weekday, isClosed: true, opensAt: null, closesAt: null }
      : { weekday, isClosed: false, opensAt: '09:30', closesAt: '21:00' },
  );

async function barberWithShop() {
  const user = await createTestUser(PREFIX, 'barber');
  const shop = await createShopFor(user);
  const [owner] = await db.select({ id: staff.id }).from(staff).where(eq(staff.shopId, shop.id));
  return { user, shop, ownerStaffId: owner!.id };
}

const putHours = (user: TestUser, hours: unknown) =>
  request(testApp()).put('/api/v1/barber/shop/hours').set('Cookie', user.cookie).send({ hours });

const addTimeOff = (user: TestUser, body: Record<string, unknown>) =>
  request(testApp()).post('/api/v1/barber/time-off').set('Cookie', user.cookie).send(body);

describe.skipIf(!runDbTests)('hours and time off routes (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  describe('PUT /api/v1/barber/shop/hours', () => {
    it('PUT replaces all 7 rows', async () => {
      const { user, shop } = await barberWithShop();
      const res = await putHours(user, week());

      expect(res.status).toBe(200);
      expect((res.body as { hours: ShopHoursDay[] }).hours).toEqual(week());
      const rows = await db.select().from(shopHours).where(eq(shopHours.shopId, shop.id));
      expect(rows).toHaveLength(7);
      const get = await request(testApp())
        .get('/api/v1/barber/shop/hours')
        .set('Cookie', user.cookie);
      expect((get.body as { hours: ShopHoursDay[] }).hours).toEqual(week());
    });

    it('PUT rejects closes_at not after opens_at', async () => {
      const { user } = await barberWithShop();
      const hours = week();
      hours[1] = { weekday: 1, isClosed: false, opensAt: '18:00', closesAt: '18:00' };
      const res = await putHours(user, hours);
      expect(res.status).toBe(400);
      expect(errorOf(res).code).toBe('VALIDATION_ERROR');
    });

    it('PUT rejects 6 rows', async () => {
      const { user } = await barberWithShop();
      expect((await putHours(user, week().slice(0, 6))).status).toBe(400);
    });

    it('401', async () => {
      const res = await request(testApp()).put('/api/v1/barber/shop/hours').send({ hours: week() });
      expect(res.status).toBe(401);
    });

    it('403 for customer', async () => {
      const customer = await createTestUser(PREFIX, 'customer');
      expect((await putHours(customer, week())).status).toBe(403);
    });

    it('403 for admin', async () => {
      const admin = await createTestUser(PREFIX, 'admin');
      expect((await putHours(admin, week())).status).toBe(403);
    });
  });

  describe('time off', () => {
    it('create shop-wide time off', async () => {
      const { user } = await barberWithShop();
      const res = await addTimeOff(user, { startsAt: iso(24), endsAt: iso(48), reason: 'Eid' });

      expect(res.status).toBe(201);
      const body = res.body as { timeOff: TimeOffItem; overlappingBookings: number };
      expect(body.timeOff).toMatchObject({ staffId: null, staffName: null, reason: 'Eid' });
      expect(body.overlappingBookings).toBe(0);
    });

    it('create staff time off', async () => {
      const { user, ownerStaffId } = await barberWithShop();
      const res = await addTimeOff(user, {
        staffId: ownerStaffId,
        startsAt: iso(24),
        endsAt: iso(30),
      });
      expect(res.status).toBe(201);
      expect((res.body as { timeOff: TimeOffItem }).timeOff).toMatchObject({
        staffId: ownerStaffId,
        staffName: 'Test Barber',
      });
    });

    it('overlapping time off rejected with 409', async () => {
      const { user, ownerStaffId } = await barberWithShop();
      const first = await addTimeOff(user, { startsAt: iso(24), endsAt: iso(48) });
      const res = await addTimeOff(user, {
        staffId: ownerStaffId,
        startsAt: iso(30),
        endsAt: iso(36),
      });

      expect(res.status).toBe(409);
      expect(errorOf(res).code).toBe('TIME_OFF_OVERLAP');
      expect(errorOf(res).details).toEqual({
        conflictId: (first.body as { timeOff: TimeOffItem }).timeOff.id,
      });
    });

    it('touching time off accepted', async () => {
      const { user } = await barberWithShop();
      const startsAt = iso(24);
      const middle = iso(30);
      expect((await addTimeOff(user, { startsAt, endsAt: middle })).status).toBe(201);
      expect((await addTimeOff(user, { startsAt: middle, endsAt: iso(36) })).status).toBe(201);
    });

    it('time off in the past rejected', async () => {
      const { user } = await barberWithShop();
      const res = await addTimeOff(user, { startsAt: iso(-48), endsAt: iso(-24) });
      expect(res.status).toBe(400);
      expect(errorOf(res).message).toBe('Time off must end in the future');
    });

    it('staff of another shop returns 403 NOT_OWNER', async () => {
      const { user } = await barberWithShop();
      const other = await barberWithShop();
      const res = await addTimeOff(user, {
        staffId: other.ownerStaffId,
        startsAt: iso(24),
        endsAt: iso(30),
      });
      expect(res.status).toBe(403);
      expect(errorOf(res).code).toBe('NOT_OWNER');
    });

    it('reports overlapping bookings count', async () => {
      const { user, shop, ownerStaffId } = await barberWithShop();
      const customer = await createTestUser(PREFIX, 'customer');
      await db.insert(bookings).values([
        {
          customerId: customer.id,
          shopId: shop.id,
          staffId: ownerStaffId,
          startsAt: new Date(Date.now() + 26 * HOUR),
          endsAt: new Date(Date.now() + 27 * HOUR),
          status: 'confirmed',
          totalPrice: 800,
        },
        {
          customerId: customer.id,
          shopId: shop.id,
          staffId: ownerStaffId,
          startsAt: new Date(Date.now() + 28 * HOUR),
          endsAt: new Date(Date.now() + 29 * HOUR),
          status: 'cancelled',
          totalPrice: 800,
        },
      ]);
      const res = await addTimeOff(user, { startsAt: iso(24), endsAt: iso(48) });

      expect(res.status).toBe(201);
      expect((res.body as { overlappingBookings: number }).overlappingBookings).toBe(1);
    });

    it('delete own time off', async () => {
      const { user } = await barberWithShop();
      const created = await addTimeOff(user, { startsAt: iso(24), endsAt: iso(30) });
      const { id } = (created.body as { timeOff: TimeOffItem }).timeOff;
      const res = await request(testApp())
        .delete(`/api/v1/barber/time-off/${id}`)
        .set('Cookie', user.cookie);
      expect(res.status).toBe(204);
    });

    it("delete other shop's time off returns 403 NOT_OWNER", async () => {
      const { user } = await barberWithShop();
      const other = await barberWithShop();
      const created = await addTimeOff(other.user, { startsAt: iso(24), endsAt: iso(30) });
      const { id } = (created.body as { timeOff: TimeOffItem }).timeOff;
      const res = await request(testApp())
        .delete(`/api/v1/barber/time-off/${id}`)
        .set('Cookie', user.cookie);
      expect(res.status).toBe(403);
      expect(errorOf(res).code).toBe('NOT_OWNER');
    });

    it('delete unknown time off returns 404', async () => {
      const { user } = await barberWithShop();
      const res = await request(testApp())
        .delete('/api/v1/barber/time-off/00000000-0000-4000-8000-000000000000')
        .set('Cookie', user.cookie);
      expect(res.status).toBe(404);
    });

    it('list hides past entries by default', async () => {
      const { user, shop } = await barberWithShop();
      await db.insert(timeOff).values({
        shopId: shop.id,
        startsAt: new Date(Date.now() - 48 * HOUR),
        endsAt: new Date(Date.now() - 24 * HOUR),
      });
      await addTimeOff(user, { startsAt: iso(24), endsAt: iso(30), reason: 'Upcoming' });
      const res = await request(testApp())
        .get('/api/v1/barber/time-off')
        .set('Cookie', user.cookie);

      expect(res.status).toBe(200);
      const items = (res.body as { data: TimeOffItem[] }).data;
      expect(items).toHaveLength(1);
      expect(items[0]?.reason).toBe('Upcoming');
    });
  });
});
