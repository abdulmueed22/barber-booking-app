import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, BookingDetail } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { bookingServices, bookings, services, shops, staff, staffServices } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import type { BookingEvents } from './events';

const PREFIX = 'test+bookings-';
const CITY = `Bookville ${randomUUID().slice(0, 8)}`;
const TZ = 'Asia/Karachi';
// 2030-01-07 is a Monday. New shops open Mon–Sat 10:00–20:00, closed Sunday; min notice 60, max 30 days.
const MON = '2030-01-07';
const NOW = fromZonedTime('2030-01-06T08:00:00', TZ);
const at = (date: string, hhmm: string) => fromZonedTime(`${date}T${hhmm}:00`, TZ).toISOString();

const app = (deps: { now?: Date; events?: BookingEvents } = {}) =>
  testApp({
    now: () => deps.now ?? NOW,
    ...(deps.events ? { bookingEvents: deps.events } : {}),
  });

function book(
  user: TestUser | null,
  body: Record<string, unknown>,
  deps?: Parameters<typeof app>[0],
) {
  const req = request(app(deps)).post('/api/v1/bookings').send(body);
  return user ? req.set('Cookie', user.cookie) : req;
}

let manual: PublicShopFixture;
let auto: PublicShopFixture;
let pendingShop: PublicShopFixture;
let secondStaffId: string;
let barber: TestUser;
let admin: TestUser;

const newCustomer = () => createTestUser(PREFIX, 'customer', 'Booking Customer');
const body = (overrides: Record<string, unknown> = {}) => ({
  shopId: manual.shop.id,
  serviceIds: [manual.serviceIds[0]!],
  startsAt: at(MON, '13:00'),
  ...overrides,
});
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;

describe.skipIf(!runDbTests)('POST /bookings (real database)', () => {
  beforeAll(async () => {
    barber = await createTestUser(PREFIX, 'barber');
    admin = await createTestUser(PREFIX, 'admin', 'Test Admin');
    manual = await createPublicShop(PREFIX, {
      name: 'Manual Cuts',
      city: CITY,
      services: [
        { name: 'Haircut', price: 800 },
        { name: 'Beard', price: 450.5 },
      ],
    });
    auto = await createPublicShop(PREFIX, { name: 'Auto Cuts', city: CITY });
    await db.update(shops).set({ autoConfirm: true }).where(eq(shops.id, auto.shop.id));
    pendingShop = await createPublicShop(PREFIX, {
      name: 'Pending Cuts',
      city: CITY,
      status: 'pending',
    });
    const [second] = await db
      .insert(staff)
      .values({ shopId: manual.shop.id, name: 'Second Barber' })
      .returning({ id: staff.id });
    secondStaffId = second!.id;
    await db
      .insert(staffServices)
      .values(manual.serviceIds.map((serviceId) => ({ staffId: secondStaffId, serviceId })));
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('creates a pending booking at a manual-confirm shop', async () => {
    const customer = await newCustomer();
    const res = await book(customer, body({ note: '  Short on the sides ' }));
    expect(res.status).toBe(201);
    const detail = res.body as BookingDetail;
    expect(detail).toMatchObject({
      status: 'pending',
      startsAt: at(MON, '13:00'),
      endsAt: at(MON, '13:30'),
      totalPrice: 800,
      note: 'Short on the sides',
      canCancel: true,
      canReschedule: true,
      staff: { id: manual.ownerStaffId },
      shop: { id: manual.shop.id, timezone: TZ, address: '12 Main Boulevard' },
    });
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('creates a confirmed booking at an auto-confirm shop', async () => {
    const customer = await newCustomer();
    const res = await book(customer, {
      shopId: auto.shop.id,
      serviceIds: [auto.serviceIds[0]!],
      startsAt: at(MON, '10:00'),
    });
    expect(res.status).toBe(201);
    expect((res.body as BookingDetail).status).toBe('confirmed');
  });

  it('copies service name, price and duration, and adds up the total', async () => {
    const customer = await newCustomer();
    const res = await book(
      customer,
      body({ serviceIds: manual.serviceIds, startsAt: at(MON, '15:00') }),
    );
    expect(res.status).toBe(201);
    const detail = res.body as BookingDetail;
    expect(detail.totalPrice).toBe(1250.5);
    expect(detail.endsAt).toBe(at(MON, '16:00'));
    await db.update(services).set({ price: 999 }).where(eq(services.id, manual.serviceIds[0]!));
    try {
      const lines = await db
        .select()
        .from(bookingServices)
        .where(eq(bookingServices.bookingId, detail.id));
      expect(
        lines.map((l) => [l.serviceName, Number(l.priceAtBooking), l.durationAtBooking]).sort(),
      ).toEqual([
        ['Beard', 450.5, 30],
        ['Haircut', 800, 30],
      ]);
      const again = await request(app())
        .get(`/api/v1/bookings/${detail.id}`)
        .set('Cookie', customer.cookie);
      expect((again.body as BookingDetail).totalPrice).toBe(1250.5);
    } finally {
      await db.update(services).set({ price: 800 }).where(eq(services.id, manual.serviceIds[0]!));
    }
  });

  it('any staff picks the first free staff', async () => {
    const first = await newCustomer();
    const second = await newCustomer();
    const a = await book(first, body({ startsAt: at(MON, '17:00') }));
    const b = await book(second, body({ startsAt: at(MON, '17:00') }));
    expect([a.status, b.status]).toEqual([201, 201]);
    expect((a.body as BookingDetail).staff.id).toBe(manual.ownerStaffId);
    expect((b.body as BookingDetail).staff.id).toBe(secondStaffId);
  });

  it('401 without cookie', async () => {
    const res = await book(null, body());
    expect(res.status).toBe(401);
  });

  it('403 for barber and admin', async () => {
    for (const user of [barber, admin]) {
      const res = await book(user, body());
      expect(res.status).toBe(403);
    }
  });

  it('unverified customer → 403 EMAIL_NOT_VERIFIED before any slot work', async () => {
    const customer = await createTestUser(PREFIX, 'customer', 'Unverified', {
      emailVerified: false,
    });
    const res = await book(customer, body());
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('EMAIL_NOT_VERIFIED');
    // Before slot work: even a pending (unbookable) shop answers 403, not 404.
    const pending = await book(customer, {
      shopId: pendingShop.shop.id,
      serviceIds: [pendingShop.serviceIds[0]!],
      startsAt: at(MON, '13:00'),
    });
    expect(codeOf(pending)).toBe('EMAIL_NOT_VERIFIED');
  });

  it('barber and admin still get 403 by role, not EMAIL_NOT_VERIFIED', async () => {
    for (const role of ['barber', 'admin'] as const) {
      const user = await createTestUser(PREFIX, role, 'Unverified Staff', { emailVerified: false });
      const res = await book(user, body());
      expect(res.status).toBe(403);
      expect(codeOf(res)).not.toBe('EMAIL_NOT_VERIFIED');
    }
  });

  it('404 for a pending shop', async () => {
    const customer = await newCustomer();
    const res = await book(customer, {
      shopId: pendingShop.shop.id,
      serviceIds: [pendingShop.serviceIds[0]!],
      startsAt: at(MON, '13:00'),
    });
    expect(res.status).toBe(404);
  });

  it('400 for each validation and unavailable case', async () => {
    const customer = await newCustomer();
    const cases: [Record<string, unknown>, string][] = [
      [{ ...body(), startsAt: undefined }, 'VALIDATION_ERROR'],
      [{ ...body(), extra: true }, 'VALIDATION_ERROR'],
      [{ ...body(), note: 'x'.repeat(501) }, 'VALIDATION_ERROR'],
      [{ ...body(), serviceIds: [] }, 'VALIDATION_ERROR'],
      [{ ...body(), serviceIds: [auto.serviceIds[0]!] }, 'SERVICE_UNAVAILABLE'],
      [{ ...body(), staffId: auto.ownerStaffId }, 'STAFF_UNAVAILABLE'],
    ];
    for (const [payload, code] of cases) {
      const res = await book(customer, payload);
      expect(res.status, code).toBe(400);
      expect(codeOf(res)).toBe(code);
    }
  });

  it('409 SLOT_UNAVAILABLE off grid, before min notice, beyond max days, on a closed day', async () => {
    const customer = await newCustomer();
    const cases: [string, Date | undefined][] = [
      [at(MON, '13:07'), undefined],
      [at(MON, '11:00'), fromZonedTime(`${MON}T10:20:00`, TZ)],
      [at('2030-03-04', '13:00'), undefined],
      [at('2030-01-13', '13:00'), undefined],
      [at(MON, '19:45'), undefined],
    ];
    for (const [startsAt, now] of cases) {
      const res = await book(customer, body({ startsAt }), now ? { now } : {});
      expect(res.status, startsAt).toBe(409);
      expect(codeOf(res)).toBe('SLOT_UNAVAILABLE');
    }
  });

  it('409 SLOT_TAKEN when the slot is booked', async () => {
    const first = await newCustomer();
    const second = await newCustomer();
    expect(
      (await book(first, body({ startsAt: at(MON, '18:00'), staffId: secondStaffId }))).status,
    ).toBe(201);
    const res = await book(second, body({ startsAt: at(MON, '18:15'), staffId: secondStaffId }));
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('SLOT_TAKEN');
  });

  it('409 BOOKING_OVERLAP across two shops', async () => {
    const customer = await newCustomer();
    expect((await book(customer, body({ startsAt: at(MON, '14:00') }))).status).toBe(201);
    const res = await book(customer, {
      shopId: auto.shop.id,
      serviceIds: [auto.serviceIds[0]!],
      startsAt: at(MON, '14:15'),
    });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('BOOKING_OVERLAP');
  });

  it('409 BOOKING_LIMIT at 10 upcoming', async () => {
    const customer = await newCustomer();
    await db.insert(bookings).values(
      Array.from({ length: 10 }, (_, i) => ({
        customerId: customer.id,
        shopId: auto.shop.id,
        staffId: auto.ownerStaffId,
        startsAt: fromZonedTime(`2030-01-${String(15 + i).padStart(2, '0')}T19:00:00`, TZ),
        endsAt: fromZonedTime(`2030-01-${String(15 + i).padStart(2, '0')}T19:30:00`, TZ),
        status: 'confirmed' as const,
        totalPrice: 800,
      })),
    );
    const res = await book(customer, body({ startsAt: at(MON, '16:00') }));
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('BOOKING_LIMIT');
  });

  it('calls events.created after commit and not on failure', async () => {
    const customer = await newCustomer();
    const created = vi.fn((_booking: BookingDetail) => Promise.resolve());
    const events: BookingEvents = {
      created,
      confirmed: () => Promise.resolve(),
      cancelled: () => Promise.resolve(),
      rescheduled: () => Promise.resolve(),
    };
    const ok = await book(customer, body({ startsAt: at(MON, '12:00') }), { events });
    expect(ok.status).toBe(201);
    expect(created).toHaveBeenCalledTimes(1);
    expect(created.mock.calls[0]![0].id).toBe((ok.body as BookingDetail).id);
    const fail = await book(customer, body({ startsAt: at(MON, '12:07') }), { events });
    expect(fail.status).toBe(409);
    expect(created).toHaveBeenCalledTimes(1);
  });

  it('event error does not fail the request', async () => {
    const customer = await newCustomer();
    const events: BookingEvents = {
      created: () => Promise.reject(new Error('smtp down')),
      confirmed: () => Promise.resolve(),
      cancelled: () => Promise.resolve(),
      rescheduled: () => Promise.resolve(),
    };
    const res = await book(customer, body({ startsAt: at(MON, '11:30') }), { events });
    expect(res.status).toBe(201);
  });

  it('never returns customer_id', async () => {
    const customer = await newCustomer();
    const res = await book(customer, body({ startsAt: at(MON, '19:00') }));
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain(customer.id);
    expect(res.body).not.toHaveProperty('customerId');
  });

  describe('GET /bookings/:id', () => {
    it('owner gets 200; another customer, barber and admin get 403; unknown id 404', async () => {
      const owner = await newCustomer();
      const other = await newCustomer();
      const created = await book(owner, body({ startsAt: at('2030-01-08', '13:00') }));
      expect(created.status).toBe(201);
      const id = (created.body as BookingDetail).id;
      const get = (user: TestUser, bookingId = id) =>
        request(app()).get(`/api/v1/bookings/${bookingId}`).set('Cookie', user.cookie);

      expect((await get(owner)).status).toBe(200);
      for (const user of [other, barber, admin]) {
        expect((await get(user)).status).toBe(403);
      }
      expect((await get(owner, randomUUID())).status).toBe(404);
      expect((await get(owner, 'nope')).status).toBe(400);
      expect((await request(app()).get(`/api/v1/bookings/${id}`)).status).toBe(401);
    });
  });
});
