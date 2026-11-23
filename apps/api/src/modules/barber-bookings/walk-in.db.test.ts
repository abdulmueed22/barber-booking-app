import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, BarberBooking, SlotsResponse } from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { staff, staffServices, timeOff } from '../../db/schema';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import type { BookingEvents } from '../bookings/events';

const PREFIX = 'test+walkin-';
const CITY = `Walkin ${randomUUID().slice(0, 8)}`;
// 2030-01-07 is a Monday; shops open Mon–Sat 10:00–20:00, min notice 60, max 30 days.
const MON = '2030-01-07';
const TUE = '2030-01-08';
const NOW = pkt(MON, '12:00');

const app = (events?: BookingEvents) =>
  testApp({ now: () => NOW, ...(events ? { bookingEvents: events } : {}) });
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const messageOf = (res: request.Response) => (res.body as ApiErrorBody).error.message;

let solo: PublicShopFixture;
let duo: PublicShopFixture;
let duoSecondStaffId: string;
let pendingShop: PublicShopFixture;
let customer: TestUser;
let admin: TestUser;

function walkIn(user: TestUser, body: Record<string, unknown>, events?: BookingEvents) {
  return request(app(events))
    .post('/api/v1/barber/bookings/walk-in')
    .set('Cookie', user.cookie)
    .send(body);
}
const soloBody = (start: Date, extra: Record<string, unknown> = {}) => ({
  serviceIds: [solo.serviceIds[0]!],
  startsAt: start.toISOString(),
  ...extra,
});

describe.skipIf(!runDbTests)('POST /barber/bookings/walk-in (real database)', () => {
  beforeAll(async () => {
    solo = await createPublicShop(PREFIX, {
      name: 'Solo Cuts',
      city: CITY,
      services: [{ name: 'Haircut', price: 900 }],
    });
    duo = await createPublicShop(PREFIX, { name: 'Duo Cuts', city: CITY });
    const [second] = await db
      .insert(staff)
      .values({ shopId: duo.shop.id, name: 'Second' })
      .returning({ id: staff.id });
    duoSecondStaffId = second!.id;
    await db
      .insert(staffServices)
      .values({ staffId: duoSecondStaffId, serviceId: duo.serviceIds[0]! });
    pendingShop = await createPublicShop(PREFIX, {
      name: 'Pending Cuts',
      city: CITY,
      status: 'pending',
    });
    customer = await createTestUser(PREFIX, 'customer', 'Walkin Customer');
    admin = await createTestUser(PREFIX, 'admin', 'Walkin Admin');
    await db.insert(timeOff).values({
      shopId: solo.shop.id,
      staffId: null,
      startsAt: pkt(MON, '17:00'),
      endsAt: pkt(MON, '18:00'),
      reason: 'Prayer break',
    });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('creates a confirmed walk-in with no customer and copies service prices', async () => {
    const res = await walkIn(
      solo.user,
      soloBody(pkt(MON, '14:05'), { walkInName: '  Ahmed ', note: 'Beard trim too' }),
    );
    expect(res.status).toBe(201);
    expect(res.body as BarberBooking).toMatchObject({
      status: 'confirmed',
      isWalkIn: true,
      walkInName: 'Ahmed',
      customer: null,
      note: 'Beard trim too',
      startsAt: pkt(MON, '14:05').toISOString(),
      endsAt: pkt(MON, '14:35').toISOString(),
      totalPrice: 900,
      services: [{ name: 'Haircut', price: 900, durationMin: 30 }],
      staff: { id: solo.ownerStaffId },
      actions: ['cancel'],
    });
  });

  it('an empty name is stored as null', async () => {
    const res = await walkIn(solo.user, soloBody(pkt(MON, '15:00'), { walkInName: '   ' }));
    expect(res.status).toBe(201);
    expect((res.body as BarberBooking).walkInName).toBeNull();
  });

  it('removes the slot from GET /shops/:id/slots and blocks a customer booking', async () => {
    const start = pkt(TUE, '15:00');
    const slots = async () =>
      (
        (
          await request(app()).get(
            `/api/v1/shops/${solo.shop.id}/slots?date=${TUE}&serviceIds=${solo.serviceIds[0]}`,
          )
        ).body as SlotsResponse
      ).slots.map((s) => s.start);
    expect(await slots()).toContain(start.toISOString());
    expect((await walkIn(solo.user, soloBody(start))).status).toBe(201);
    expect(await slots()).not.toContain(start.toISOString());

    const booking = await request(app())
      .post('/api/v1/bookings')
      .set('Cookie', customer.cookie)
      .send({ shopId: solo.shop.id, serviceIds: [solo.serviceIds[0]], startsAt: start });
    expect(booking.status).toBe(409);
    expect(codeOf(booking)).toBe('SLOT_TAKEN');
  });

  it('first free barber picks the free staff', async () => {
    await insertTestBooking({
      shopId: duo.shop.id,
      staffId: duo.ownerStaffId,
      serviceId: duo.serviceIds[0]!,
      start: pkt(MON, '16:00'),
      customerId: customer.id,
    });
    const res = await walkIn(duo.user, {
      serviceIds: [duo.serviceIds[0]],
      startsAt: pkt(MON, '16:00').toISOString(),
    });
    expect(res.status).toBe(201);
    expect((res.body as BarberBooking).staff.id).toBe(duoSecondStaffId);
  });

  it('409 SLOT_TAKEN when the given staff is busy', async () => {
    const res = await walkIn(duo.user, {
      serviceIds: [duo.serviceIds[0]],
      staffId: duo.ownerStaffId,
      startsAt: pkt(MON, '16:10').toISOString(),
    });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('SLOT_TAKEN');
  });

  it('409 SLOT_TAKEN when every barber is busy', async () => {
    // 16:00 is now taken by both duo staff (customer booking + the walk-in above).
    const res = await walkIn(duo.user, {
      serviceIds: [duo.serviceIds[0]],
      startsAt: pkt(MON, '16:15').toISOString(),
    });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('SLOT_TAKEN');
  });

  it('409 SLOT_UNAVAILABLE for each broken rule, with its own message', async () => {
    const cases: [string, Date, RegExp][] = [
      ['outside hours', pkt(MON, '19:45'), /opening hours/],
      ['in time off', pkt(MON, '17:30'), /off at that time/],
      ['35 minutes in the past', pkt(MON, '11:25'), /30 minutes ago/],
      ['a 7-minute start', pkt(MON, '12:07'), /5-minute mark/],
      ['beyond max days', pkt('2030-02-20', '12:00'), /within 30 days/],
    ];
    for (const [name, start, message] of cases) {
      const res = await walkIn(solo.user, soloBody(start));
      expect({ name, status: res.status, code: codeOf(res) }).toEqual({
        name,
        status: 409,
        code: 'SLOT_UNAVAILABLE',
      });
      expect(messageOf(res)).toMatch(message);
    }
  });

  it('allows a start 30 minutes ago and inside min notice', async () => {
    expect((await walkIn(solo.user, soloBody(pkt(MON, '11:30')))).status).toBe(201);
    expect((await walkIn(solo.user, soloBody(pkt(MON, '12:20')))).status).toBe(201);
  });

  it('400 for a service of another shop and for staff of another shop', async () => {
    const service = await walkIn(solo.user, {
      serviceIds: [duo.serviceIds[0]],
      startsAt: pkt(MON, '13:00').toISOString(),
    });
    expect(service.status).toBe(400);
    expect(codeOf(service)).toBe('SERVICE_UNAVAILABLE');
    const member = await walkIn(
      solo.user,
      soloBody(pkt(MON, '13:00'), { staffId: duoSecondStaffId }),
    );
    expect(member.status).toBe(400);
    expect(codeOf(member)).toBe('STAFF_UNAVAILABLE');
  });

  it('400 VALIDATION_ERROR for a bad body', async () => {
    const start = pkt(MON, '13:00').toISOString();
    const bodies: [string, Record<string, unknown>][] = [
      ['empty serviceIds', { serviceIds: [], startsAt: start }],
      ['an unknown key', { serviceIds: [solo.serviceIds[0]], startsAt: start, customerId: 'x' }],
      ['a non-ISO startsAt', { serviceIds: [solo.serviceIds[0]], startsAt: 'tomorrow 5pm' }],
      ['a name over 100 characters', soloBody(pkt(MON, '13:00'), { walkInName: 'x'.repeat(101) })],
    ];
    for (const [name, body] of bodies) {
      const res = await walkIn(solo.user, body);
      expect({ name, status: res.status, code: codeOf(res) }).toEqual({
        name,
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
  });

  it('409 INVALID_SHOP_STATUS for a pending shop', async () => {
    const res = await walkIn(pendingShop.user, {
      serviceIds: [pendingShop.serviceIds[0]],
      startsAt: pkt(MON, '13:00').toISOString(),
    });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('INVALID_SHOP_STATUS');
  });

  it('403 for customer and admin', async () => {
    for (const user of [customer, admin]) {
      const res = await walkIn(user, soloBody(pkt(MON, '13:00')));
      expect(res.status).toBe(403);
    }
  });

  it('emits no events', async () => {
    const spy = vi.fn(() => Promise.resolve());
    const events: BookingEvents = {
      created: spy,
      confirmed: spy,
      cancelled: spy,
      rescheduled: spy,
    };
    expect((await walkIn(solo.user, soloBody(pkt(MON, '18:30')), events)).status).toBe(201);
    expect(spy).not.toHaveBeenCalled();
  });
});
