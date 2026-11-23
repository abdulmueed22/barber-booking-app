import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, BookingDetail, SlotsResponse } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings, services, shops } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import type { BookingEvents } from './events';

const PREFIX = 'test+changes-';
const CITY = `Changeville ${randomUUID().slice(0, 8)}`;
const TZ = 'Asia/Karachi';
const MON = '2030-01-07'; // Monday; shops open Mon–Sat 10:00–20:00
const NOW = fromZonedTime('2030-01-06T08:00:00', TZ);
const iso = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, TZ).toISOString();

type Deps = { now?: Date; events?: BookingEvents };
const app = (deps: Deps = {}) =>
  testApp({ now: () => deps.now ?? NOW, ...(deps.events ? { bookingEvents: deps.events } : {}) });

let manual: PublicShopFixture;
let auto: PublicShopFixture;

const newCustomer = () => createTestUser(PREFIX, 'customer', 'Change Customer');
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;

async function bookAt(user: TestUser, fixture: PublicShopFixture, hhmm: string, date = MON) {
  const res = await request(app())
    .post('/api/v1/bookings')
    .set('Cookie', user.cookie)
    .send({
      shopId: fixture.shop.id,
      serviceIds: [fixture.serviceIds[0]!],
      staffId: fixture.ownerStaffId,
      startsAt: iso(date, hhmm),
    });
  expect(res.status, `book ${hhmm}`).toBe(201);
  return res.body as BookingDetail;
}

const cancel = (user: TestUser, id: string, body: object = {}, deps?: Deps) =>
  request(app(deps)).post(`/api/v1/bookings/${id}/cancel`).set('Cookie', user.cookie).send(body);
const move = (user: TestUser, id: string, body: object, deps?: Deps) =>
  request(app(deps)).patch(`/api/v1/bookings/${id}`).set('Cookie', user.cookie).send(body);

describe.skipIf(!runDbTests)('cancel and reschedule (real database)', () => {
  beforeAll(async () => {
    manual = await createPublicShop(PREFIX, { name: 'Change Manual', city: CITY });
    auto = await createPublicShop(PREFIX, { name: 'Change Auto', city: CITY });
    await db.update(shops).set({ autoConfirm: true }).where(eq(shops.id, auto.shop.id));
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('cancels a confirmed booking and frees the slot', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, auto, '10:00');
    expect(booking.status).toBe('confirmed');
    const res = await cancel(customer, booking.id, { reason: '  Running late ' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'customer',
      cancelReason: 'Running late',
      canCancel: false,
      canReschedule: false,
    });
    const slots = await request(app())
      .get(`/api/v1/shops/${auto.shop.id}/slots`)
      .query({ date: MON, serviceIds: auto.serviceIds[0] });
    expect((slots.body as SlotsResponse).slots.map((s) => s.start)).toContain(iso(MON, '10:00'));
  });

  it('409 CHANGE_WINDOW_CLOSED at 1 h 59 min', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '13:00');
    const now = fromZonedTime(`${MON}T11:01:00`, TZ);
    const res = await cancel(customer, booking.id, {}, { now });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('CHANGE_WINDOW_CLOSED');
    const moved = await move(customer, booking.id, { startsAt: iso(MON, '15:00') }, { now });
    expect(codeOf(moved)).toBe('CHANGE_WINDOW_CLOSED');
  });

  it('allows cancel at exactly 2 h', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '13:30');
    const res = await cancel(
      customer,
      booking.id,
      {},
      { now: fromZonedTime(`${MON}T11:30:00`, TZ) },
    );
    expect(res.status).toBe(200);
  });

  it('409 INVALID_BOOKING_STATUS for a completed or cancelled booking', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '10:00', '2030-01-08');
    await db.update(bookings).set({ status: 'completed' }).where(eq(bookings.id, booking.id));
    for (const res of [
      await cancel(customer, booking.id),
      await move(customer, booking.id, { startsAt: iso('2030-01-08', '12:00') }),
      await request(app())
        .get(`/api/v1/bookings/${booking.id}/slots`)
        .query({ date: '2030-01-08' })
        .set('Cookie', customer.cookie),
    ]) {
      expect(res.status).toBe(409);
      expect(codeOf(res)).toBe('INVALID_BOOKING_STATUS');
    }
  });

  it('reschedules to a free slot and keeps prices', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '14:00');
    await db.update(services).set({ price: 999 }).where(eq(services.id, manual.serviceIds[0]!));
    try {
      const res = await move(customer, booking.id, { startsAt: iso(MON, '15:00') });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: booking.id,
        startsAt: iso(MON, '15:00'),
        endsAt: iso(MON, '15:30'),
        totalPrice: 800,
        services: [{ price: 800 }],
      });
    } finally {
      await db.update(services).set({ price: 800 }).where(eq(services.id, manual.serviceIds[0]!));
    }
  });

  it('reschedule can move 15 minutes later, overlapping its own old time', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '16:00');
    const res = await move(customer, booking.id, {
      startsAt: iso(MON, '16:15'),
      staffId: manual.ownerStaffId,
    });
    expect(res.status).toBe(200);
    expect((res.body as BookingDetail).startsAt).toBe(iso(MON, '16:15'));
  });

  it('reschedule slots leave the booking itself out of busy times', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '18:00');
    const res = await request(app())
      .get(`/api/v1/bookings/${booking.id}/slots`)
      .query({ date: MON, staffId: manual.ownerStaffId })
      .set('Cookie', customer.cookie);
    expect(res.status).toBe(200);
    const starts = (res.body as SlotsResponse).slots.map((s) => s.start);
    expect(starts).toContain(iso(MON, '18:00'));
    expect(starts).toContain(iso(MON, '18:15'));
  });

  it('reschedule to a taken slot gives 409 SLOT_TAKEN', async () => {
    const mine = await newCustomer();
    const theirs = await newCustomer();
    const booking = await bookAt(mine, manual, '11:00');
    await bookAt(theirs, manual, '17:00');
    const res = await move(mine, booking.id, {
      startsAt: iso(MON, '17:00'),
      staffId: manual.ownerStaffId,
    });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('SLOT_TAKEN');
  });

  it('reschedule into another own booking gives 409 BOOKING_OVERLAP', async () => {
    const customer = await newCustomer();
    const first = await bookAt(customer, manual, '10:00', '2030-01-09');
    await bookAt(customer, auto, '12:00', '2030-01-09');
    const res = await move(customer, first.id, { startsAt: iso('2030-01-09', '12:00') });
    expect(codeOf(res)).toBe('BOOKING_OVERLAP');
  });

  it('manual-confirm shop returns to pending', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, manual, '12:00', '2030-01-10');
    await db.update(bookings).set({ status: 'confirmed' }).where(eq(bookings.id, booking.id));
    const res = await move(customer, booking.id, { startsAt: iso('2030-01-10', '13:00') });
    expect(res.status).toBe(200);
    expect((res.body as BookingDetail).status).toBe('pending');
  });

  it('auto-confirm shop stays confirmed', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, auto, '12:00', '2030-01-10');
    const res = await move(customer, booking.id, { startsAt: iso('2030-01-10', '14:00') });
    expect(res.status).toBe(200);
    expect((res.body as BookingDetail).status).toBe('confirmed');
  });

  it('reschedule fails 400 when a service was deactivated', async () => {
    const customer = await newCustomer();
    const booking = await bookAt(customer, auto, '10:00', '2030-01-11');
    await db.update(services).set({ isActive: false }).where(eq(services.id, auto.serviceIds[0]!));
    try {
      const res = await move(customer, booking.id, { startsAt: iso('2030-01-11', '12:00') });
      expect(res.status).toBe(400);
      expect(codeOf(res)).toBe('SERVICE_UNAVAILABLE');
    } finally {
      await db.update(services).set({ isActive: true }).where(eq(services.id, auto.serviceIds[0]!));
    }
  });

  it('events called once per change', async () => {
    const customer = await newCustomer();
    const cancelled = vi.fn((_b: BookingDetail) => Promise.resolve());
    const rescheduled = vi.fn((_b: BookingDetail) => Promise.resolve());
    const events: BookingEvents = {
      created: () => Promise.resolve(),
      confirmed: () => Promise.resolve(),
      cancelled,
      rescheduled,
    };
    const booking = await bookAt(customer, manual, '10:00', '2030-01-12');
    expect(
      (await move(customer, booking.id, { startsAt: iso('2030-01-12', '11:00') }, { events }))
        .status,
    ).toBe(200);
    expect(rescheduled).toHaveBeenCalledTimes(1);
    expect((await cancel(customer, booking.id, {}, { events })).status).toBe(200);
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(cancelled.mock.calls[0]![0].status).toBe('cancelled');
  });

  it('rescheduling to the same time and barber changes nothing', async () => {
    const customer = await newCustomer();
    const rescheduled = vi.fn((_b: BookingDetail) => Promise.resolve());
    const events: BookingEvents = {
      created: () => Promise.resolve(),
      confirmed: () => Promise.resolve(),
      cancelled: () => Promise.resolve(),
      rescheduled,
    };
    const booking = await bookAt(customer, manual, '15:00', '2030-01-11');
    await db.update(bookings).set({ status: 'confirmed' }).where(eq(bookings.id, booking.id));
    const res = await move(
      customer,
      booking.id,
      { startsAt: iso('2030-01-11', '15:00'), staffId: manual.ownerStaffId },
      { events },
    );
    expect(res.status).toBe(200);
    expect((res.body as BookingDetail).status).toBe('confirmed');
    expect(rescheduled).not.toHaveBeenCalled();
  });

  it('a parallel create and reschedule by one customer cannot overlap', async () => {
    const customer = await newCustomer();
    const existing = await bookAt(customer, manual, '10:00', '2030-01-12');
    const [moved, created] = await Promise.all([
      move(customer, existing.id, { startsAt: iso('2030-01-12', '16:00') }),
      request(app())
        .post('/api/v1/bookings')
        .set('Cookie', customer.cookie)
        .send({
          shopId: auto.shop.id,
          serviceIds: [auto.serviceIds[0]!],
          startsAt: iso('2030-01-12', '16:00'),
        }),
    ]);
    const ok = [moved.status === 200, created.status === 201].filter(Boolean);
    expect(ok).toHaveLength(1);
    const loser = moved.status === 200 ? created : moved;
    expect(loser.status).toBe(409);
    expect(codeOf(loser)).toBe('BOOKING_OVERLAP');
  });
});
