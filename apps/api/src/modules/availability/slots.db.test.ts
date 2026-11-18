import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, SlotsResponse } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings, services, staff, staffServices, timeOff, users } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { SLOTS_RATE_LIMIT } from './slots-routes';

const PREFIX = 'test+slots-';
const CITY = `Slotville ${randomUUID().slice(0, 8)}`;
const TZ = 'Asia/Karachi';
// 2030-01-07 is a Monday; new shops open Mon–Sat 10:00–20:00 and close on Sunday.
const MONDAY = '2030-01-07';
const TUESDAY = '2030-01-08';
const SUNDAY = '2030-01-13';
const NOW = fromZonedTime('2030-01-06T08:00:00', TZ);
const pk = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, TZ);

const app = () => testApp({ now: () => NOW });
const getSlots = (shopId: string, query: Record<string, string>, cookie?: string) => {
  const req = request(app()).get(`/api/v1/shops/${shopId}/slots`).query(query);
  return cookie ? req.set('Cookie', cookie) : req;
};
const startsOf = (body: SlotsResponse) => body.slots.map((s) => s.start);
const iso = (date: string, hhmm: string) => pk(date, hhmm).toISOString();

let shop: PublicShopFixture;
let other: PublicShopFixture;
let pending: PublicShopFixture;
let disabledOwner: PublicShopFixture;
let secondStaffId: string;
let inactiveStaffId: string;
let beardId: string;
let customer: TestUser;

async function addBooking(
  staffId: string,
  date: string,
  from: string,
  to: string,
  status: 'pending' | 'confirmed' | 'cancelled',
) {
  await db.insert(bookings).values({
    customerId: customer.id,
    shopId: shop.shop.id,
    staffId,
    startsAt: pk(date, from),
    endsAt: pk(date, to),
    status,
    totalPrice: 800,
  });
}

describe.skipIf(!runDbTests)('GET /shops/:id/slots (real database)', () => {
  beforeAll(async () => {
    customer = await createTestUser(PREFIX, 'customer', 'Slot Customer');
    shop = await createPublicShop(PREFIX, {
      name: 'Slot Shop',
      city: CITY,
      services: [
        { name: 'Haircut', price: 800 },
        { name: 'Inactive', price: 500, isActive: false },
      ],
    });
    other = await createPublicShop(PREFIX, { name: 'Slot Other', city: CITY });
    pending = await createPublicShop(PREFIX, {
      name: 'Slot Pending',
      city: CITY,
      status: 'pending',
    });
    disabledOwner = await createPublicShop(PREFIX, { name: 'Slot Disabled', city: CITY });
    await db.update(users).set({ isActive: false }).where(eq(users.id, disabledOwner.user.id));

    const [second] = await db
      .insert(staff)
      .values({ shopId: shop.shop.id, name: 'Second Barber' })
      .returning({ id: staff.id });
    secondStaffId = second!.id;
    await db
      .insert(staffServices)
      .values({ staffId: secondStaffId, serviceId: shop.serviceIds[0]! });
    const [inactive] = await db
      .insert(staff)
      .values({ shopId: shop.shop.id, name: 'Gone Barber', isActive: false })
      .returning({ id: staff.id });
    inactiveStaffId = inactive!.id;
    await db
      .insert(staffServices)
      .values({ staffId: inactiveStaffId, serviceId: shop.serviceIds[0]! });
    // Only the second barber offers beard trims.
    const [beard] = await db
      .insert(services)
      .values({ shopId: shop.shop.id, name: 'Beard', durationMin: 15, price: 300 })
      .returning({ id: services.id });
    beardId = beard!.id;
    await db.insert(staffServices).values({ staffId: secondStaffId, serviceId: beardId });

    // Monday: owner busy 10:00–10:30 (confirmed) and 11:00–11:30 (pending); a cancelled booking 12:00–12:30.
    await addBooking(shop.ownerStaffId, MONDAY, '10:00', '10:30', 'confirmed');
    await addBooking(secondStaffId, MONDAY, '10:00', '10:30', 'confirmed');
    await addBooking(shop.ownerStaffId, MONDAY, '11:00', '11:30', 'pending');
    await addBooking(secondStaffId, MONDAY, '11:00', '11:30', 'pending');
    await addBooking(shop.ownerStaffId, MONDAY, '12:00', '12:30', 'cancelled');
    await addBooking(secondStaffId, MONDAY, '12:00', '12:30', 'cancelled');
    // Tuesday: shop closed 10:00–14:00, second barber off 14:00–20:00.
    await db.insert(timeOff).values([
      {
        shopId: shop.shop.id,
        staffId: null,
        startsAt: pk(TUESDAY, '10:00'),
        endsAt: pk(TUESDAY, '14:00'),
      },
      {
        shopId: shop.shop.id,
        staffId: secondStaffId,
        startsAt: pk(TUESDAY, '14:00'),
        endsAt: pk(TUESDAY, '20:00'),
      },
    ]);
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  const haircut = () => shop.serviceIds[0]!;

  it('returns slots for a guest without cookies', async () => {
    const res = await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut() });
    expect(res.status).toBe(200);
    const body = res.body as SlotsResponse;
    expect(body.date).toBe(MONDAY);
    expect(body.timezone).toBe(TZ);
    expect(body.durationMin).toBe(30);
    expect(body.reason).toBeNull();
    expect(body.nextAvailableDate).toBeNull();
    expect(body.slots.at(-1)!.start).toBe(iso(MONDAY, '19:30'));
  });

  it('sends Cache-Control no-store', async () => {
    const res = await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut() });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('same body for a guest and a logged-in customer', async () => {
    const guest = await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut() });
    const user = await getSlots(
      shop.shop.id,
      { date: MONDAY, serviceIds: haircut() },
      customer.cookie,
    );
    expect(user.status).toBe(200);
    expect(user.body).toEqual(guest.body);
  });

  it('hides starts overlapping a confirmed and a pending booking; a cancelled booking does not block', async () => {
    const body = (await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut() }))
      .body as SlotsResponse;
    const starts = startsOf(body);
    expect(starts).not.toContain(iso(MONDAY, '10:00'));
    expect(starts).not.toContain(iso(MONDAY, '10:15'));
    expect(starts).toContain(iso(MONDAY, '10:30'));
    expect(starts).not.toContain(iso(MONDAY, '10:45'));
    expect(starts).not.toContain(iso(MONDAY, '11:00'));
    expect(starts).toContain(iso(MONDAY, '11:30'));
    expect(starts).toContain(iso(MONDAY, '12:00'));
  });

  it('respects shop-wide and staff time off', async () => {
    const body = (await getSlots(shop.shop.id, { date: TUESDAY, serviceIds: haircut() }))
      .body as SlotsResponse;
    expect(body.slots[0]!.start).toBe(iso(TUESDAY, '14:00'));
    expect(body.slots.every((s) => s.staffIds.join() === shop.ownerStaffId)).toBe(true);
  });

  it('any staff merges staff ids; staffId limits to one staff', async () => {
    const any = (await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut() }))
      .body as SlotsResponse;
    const slot = any.slots.find((s) => s.start === iso(MONDAY, '13:00'))!;
    expect(slot.staffIds).toEqual([shop.ownerStaffId, secondStaffId]);
    const one = (
      await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut(), staffId: secondStaffId })
    ).body as SlotsResponse;
    expect(one.slots.every((s) => s.staffIds.join() === secondStaffId)).toBe(true);
  });

  it('only staff offering every service are candidates', async () => {
    const body = (
      await getSlots(shop.shop.id, { date: MONDAY, serviceIds: `${haircut()},${beardId}` })
    ).body as SlotsResponse;
    expect(body.durationMin).toBe(45);
    expect(body.slots.every((s) => s.staffIds.join() === secondStaffId)).toBe(true);
  });

  it('400 SERVICE_UNAVAILABLE for an inactive service, a service of another shop, and a combination no staff offers', async () => {
    for (const serviceIds of [shop.serviceIds[1]!, other.serviceIds[0]!, randomUUID()]) {
      const res = await getSlots(shop.shop.id, { date: MONDAY, serviceIds });
      expect(res.status).toBe(400);
      expect((res.body as ApiErrorBody).error.code).toBe('SERVICE_UNAVAILABLE');
    }
    // Beard only: the owner cannot, the second barber can. With the owner forced: staff unavailable.
    const combo = await getSlots(shop.shop.id, {
      date: MONDAY,
      serviceIds: beardId,
      staffId: shop.ownerStaffId,
    });
    expect((combo.body as ApiErrorBody).error.code).toBe('STAFF_UNAVAILABLE');
    await db.update(staff).set({ isActive: false }).where(eq(staff.id, secondStaffId));
    try {
      const none = await getSlots(shop.shop.id, { date: MONDAY, serviceIds: beardId });
      expect(none.status).toBe(400);
      expect((none.body as ApiErrorBody).error.code).toBe('SERVICE_UNAVAILABLE');
    } finally {
      await db.update(staff).set({ isActive: true }).where(eq(staff.id, secondStaffId));
    }
  });

  it('400 STAFF_UNAVAILABLE for staff of another shop and inactive staff', async () => {
    for (const staffId of [other.ownerStaffId, inactiveStaffId]) {
      const res = await getSlots(shop.shop.id, { date: MONDAY, serviceIds: haircut(), staffId });
      expect(res.status).toBe(400);
      expect((res.body as ApiErrorBody).error.code).toBe('STAFF_UNAVAILABLE');
    }
  });

  it('400 VALIDATION_ERROR for a bad date, empty serviceIds, 11 services, duplicate ids', async () => {
    const eleven = Array.from({ length: 11 }, () => randomUUID()).join(',');
    for (const query of [
      { date: '2030-13-01', serviceIds: haircut() },
      { date: MONDAY, serviceIds: '' },
      { date: MONDAY, serviceIds: eleven },
      { date: MONDAY, serviceIds: `${haircut()},${haircut()}` },
      { date: MONDAY },
    ]) {
      const res = await getSlots(shop.shop.id, query as Record<string, string>);
      expect(res.status).toBe(400);
      expect((res.body as ApiErrorBody).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('404 for a pending shop, a shop of a deactivated owner, an unknown id, a malformed id', async () => {
    for (const id of [pending.shop.id, disabledOwner.shop.id, randomUUID(), 'not-a-uuid']) {
      const res = await getSlots(id, { date: MONDAY, serviceIds: haircut() });
      expect(res.status).toBe(404);
      expect((res.body as ApiErrorBody).error).toMatchObject({
        code: 'NOT_FOUND',
        message: 'Shop not found',
      });
    }
  });

  it('closed day returns reason closed and nextAvailableDate', async () => {
    const body = (await getSlots(shop.shop.id, { date: SUNDAY, serviceIds: haircut() }))
      .body as SlotsResponse;
    expect(body.slots).toEqual([]);
    expect(body.reason).toBe('closed');
    expect(body.nextAvailableDate).toBe('2030-01-14');
  });

  it('a date beyond max days ahead is too_far without a next date', async () => {
    const body = (await getSlots(shop.shop.id, { date: '2030-03-01', serviceIds: haircut() }))
      .body as SlotsResponse;
    expect(body).toMatchObject({ slots: [], reason: 'too_far', nextAvailableDate: null });
  });

  it(`429 after ${SLOTS_RATE_LIMIT} requests in a minute from one IP`, async () => {
    const shared = app();
    for (let i = 0; i < SLOTS_RATE_LIMIT; i += 1) {
      const res = await request(shared).get('/api/v1/shops/not-a-uuid/slots');
      expect(res.status).toBe(404);
    }
    const res = await request(shared).get('/api/v1/shops/not-a-uuid/slots');
    expect(res.status).toBe(429);
    expect((res.body as ApiErrorBody).error.code).toBe('RATE_LIMITED');
  });
});
