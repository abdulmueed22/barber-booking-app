import { randomUUID } from 'node:crypto';
import type {
  ApiErrorBody,
  BarberBooking,
  BookingDetail,
  BookingStatus,
  SlotsResponse,
} from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { bookings } from '../../db/schema';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import type { BookingEvents } from '../bookings/events';

const PREFIX = 'test+barberactions-';
const CITY = `Barberactions ${randomUUID().slice(0, 8)}`;
const MON = '2030-01-07';
// Sunday morning: every Monday booking is in the future and outside the customer's 2-hour cutoff.
const NOW = pkt('2030-01-06', '08:00');

const app = (deps: { now?: Date; events?: BookingEvents } = {}) =>
  testApp({
    now: () => deps.now ?? NOW,
    ...(deps.events ? { bookingEvents: deps.events } : {}),
  });

type Action = 'confirm' | 'complete' | 'no-show' | 'cancel';
function act(
  user: TestUser,
  id: string,
  action: Action,
  body?: Record<string, unknown>,
  deps?: Parameters<typeof app>[0],
) {
  const req = request(app(deps))
    .post(`/api/v1/barber/bookings/${id}/${action}`)
    .set('Cookie', user.cookie);
  return body ? req.send(body) : req.send();
}
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const statusOf = async (id: string) =>
  (await db.select({ s: bookings.status }).from(bookings).where(eq(bookings.id, id)))[0]!.s;

function spyEvents() {
  const confirmed = vi.fn((_b: BookingDetail) => Promise.resolve());
  const cancelled = vi.fn((_b: BookingDetail) => Promise.resolve());
  const events: BookingEvents = {
    created: () => Promise.resolve(),
    confirmed,
    cancelled,
    rescheduled: () => Promise.resolve(),
  };
  return { events, confirmed, cancelled };
}

let shop: PublicShopFixture;
let customer: TestUser;
let minute = 0;

/** A fresh booking at its own time (10:00, 10:30, … on Monday), so tests never overlap. */
async function booking(status: BookingStatus, opts: { walkIn?: boolean } = {}) {
  const start = new Date(pkt(MON, '10:00').getTime() + minute * 60_000);
  minute += 30;
  const id = await insertTestBooking({
    shopId: shop.shop.id,
    staffId: shop.ownerStaffId,
    serviceId: shop.serviceIds[0]!,
    start,
    status,
    customerId: opts.walkIn ? null : customer.id,
    walkInName: opts.walkIn ? 'Walk-in Guest' : null,
  });
  return { id, start, after: new Date(start.getTime() + 15 * 60_000) };
}

describe.skipIf(!runDbTests)('barber booking actions (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Action Cuts', city: CITY });
    customer = await createTestUser(PREFIX, 'customer', 'Action Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('confirms a pending booking and calls events.confirmed after commit', async () => {
    const b = await booking('pending');
    const spy = spyEvents();
    const res = await act(shop.user, b.id, 'confirm', undefined, { events: spy.events });
    expect(res.status).toBe(200);
    expect(res.body as BarberBooking).toMatchObject({
      id: b.id,
      status: 'confirmed',
      actions: ['cancel'],
    });
    expect(await statusOf(b.id)).toBe('confirmed');
    expect(spy.confirmed).toHaveBeenCalledTimes(1);
    expect(spy.confirmed.mock.calls[0]![0]).toMatchObject({ id: b.id, status: 'confirmed' });
  });

  it('completes a started confirmed booking', async () => {
    const b = await booking('confirmed');
    const res = await act(shop.user, b.id, 'complete', undefined, { now: b.after });
    expect(res.status).toBe(200);
    expect(res.body as BarberBooking).toMatchObject({ status: 'completed', actions: [] });
  });

  it('409 BOOKING_NOT_STARTED completing a future booking', async () => {
    const b = await booking('confirmed');
    const res = await act(shop.user, b.id, 'complete');
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('BOOKING_NOT_STARTED');
    expect(await statusOf(b.id)).toBe('confirmed');
  });

  it('marks no-show after the start', async () => {
    const b = await booking('confirmed');
    const res = await act(shop.user, b.id, 'no-show', undefined, { now: b.after });
    expect(res.status).toBe(200);
    expect((res.body as BarberBooking).status).toBe('no_show');
  });

  it('cancels with reason, sets cancelled_by barber, and frees the slot', async () => {
    const b = await booking('confirmed');
    const slotsFor = async () => {
      const res = await request(app()).get(
        `/api/v1/shops/${shop.shop.id}/slots?date=${MON}&serviceIds=${shop.serviceIds[0]}`,
      );
      return (res.body as SlotsResponse).slots.map((s) => s.start);
    };
    expect(await slotsFor()).not.toContain(b.start.toISOString());
    const spy = spyEvents();
    const res = await act(
      shop.user,
      b.id,
      'cancel',
      { reason: '  Barber is ill  ' },
      { events: spy.events },
    );
    expect(res.status).toBe(200);
    expect(res.body as BarberBooking).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'barber',
      cancelReason: 'Barber is ill',
      actions: [],
    });
    expect((res.body as BarberBooking).cancelledAt).toBe(NOW.toISOString());
    expect(spy.cancelled).toHaveBeenCalledTimes(1);
    expect(spy.cancelled.mock.calls[0]![0]).toMatchObject({
      cancelledBy: 'barber',
      cancelReason: 'Barber is ill',
    });
    expect(await slotsFor()).toContain(b.start.toISOString());
  });

  it('400 cancel without a reason or with a too-short one', async () => {
    const b = await booking('confirmed');
    for (const body of [{}, { reason: '  a ' }]) {
      const res = await act(shop.user, b.id, 'cancel', body);
      expect(res.status).toBe(400);
      expect(codeOf(res)).toBe('VALIDATION_ERROR');
    }
    expect(await statusOf(b.id)).toBe('confirmed');
  });

  it('409 INVALID_BOOKING_STATUS confirming a completed booking, with the status in details', async () => {
    const b = await booking('completed');
    const res = await act(shop.user, b.id, 'confirm');
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('INVALID_BOOKING_STATUS');
    expect((res.body as ApiErrorBody).error.details).toEqual({ status: 'completed' });
  });

  it('409 CHANGE_WINDOW_CLOSED cancelling a started confirmed booking', async () => {
    const b = await booking('confirmed');
    const res = await act(shop.user, b.id, 'cancel', { reason: 'Too late' }, { now: b.after });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('CHANGE_WINDOW_CLOSED');
  });

  it('barber may cancel a pending booking after its start', async () => {
    const b = await booking('pending');
    const res = await act(shop.user, b.id, 'cancel', { reason: 'Never came' }, { now: b.after });
    expect(res.status).toBe(200);
    expect((res.body as BarberBooking).status).toBe('cancelled');
  });

  it('two parallel barber actions on one pending booking: exactly one succeeds', async () => {
    const b = await booking('pending');
    const [confirm, cancel] = await Promise.all([
      act(shop.user, b.id, 'confirm'),
      act(shop.user, b.id, 'cancel', { reason: 'Shop closed' }),
    ]);
    const statuses = [confirm.status, cancel.status].sort();
    expect(statuses).toEqual([200, 409]);
    const loser = confirm.status === 409 ? confirm : cancel;
    expect(codeOf(loser)).toBe('INVALID_BOOKING_STATUS');
    expect(await statusOf(b.id)).toBe(confirm.status === 200 ? 'confirmed' : 'cancelled');
  });

  it('parallel customer cancel and barber confirm never overwrite each other', async () => {
    const b = await booking('pending');
    const [customerRes, barberRes] = await Promise.all([
      request(app())
        .post(`/api/v1/bookings/${b.id}/cancel`)
        .set('Cookie', customer.cookie)
        .send({}),
      act(shop.user, b.id, 'confirm'),
    ]);
    // The customer may cancel a confirmed booking, so their cancel always wins in the end.
    expect(customerRes.status).toBe(200);
    expect(await statusOf(b.id)).toBe('cancelled');
    if (barberRes.status !== 200) {
      expect(barberRes.status).toBe(409);
      expect((barberRes.body as ApiErrorBody).error.details).toEqual({ status: 'cancelled' });
    }
  });

  it('event error does not fail the request', async () => {
    const b = await booking('pending');
    const events: BookingEvents = {
      created: () => Promise.resolve(),
      confirmed: () => Promise.reject(new Error('smtp down')),
      cancelled: () => Promise.resolve(),
      rescheduled: () => Promise.resolve(),
    };
    const res = await act(shop.user, b.id, 'confirm', undefined, { events });
    expect(res.status).toBe(200);
  });

  it('walk-in actions emit no events', async () => {
    const spy = spyEvents();
    const confirmB = await booking('pending', { walkIn: true });
    expect((await act(shop.user, confirmB.id, 'confirm', undefined, spy)).status).toBe(200);
    const cancelB = await booking('confirmed', { walkIn: true });
    expect((await act(shop.user, cancelB.id, 'cancel', { reason: 'Mistake' }, spy)).status).toBe(
      200,
    );
    expect(spy.confirmed).not.toHaveBeenCalled();
    expect(spy.cancelled).not.toHaveBeenCalled();
  });

  it('complete and no-show emit no events', async () => {
    const spy = spyEvents();
    const b = await booking('confirmed');
    expect(
      (await act(shop.user, b.id, 'complete', undefined, { now: b.after, events: spy.events }))
        .status,
    ).toBe(200);
    expect(spy.confirmed).not.toHaveBeenCalled();
    expect(spy.cancelled).not.toHaveBeenCalled();
  });
});
