import { randomUUID } from 'node:crypto';
import type { BookingDetail } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

/**
 * Every /bookings route: 401 without a cookie, 403 for barber and admin, and 403 for another customer's
 * booking (Phase 3 review lesson: cover every route, not one per module).
 */
const PREFIX = 'test+bookingroles-';
const TZ = 'Asia/Karachi';
const NOW = fromZonedTime('2030-01-06T08:00:00', TZ);
const START = fromZonedTime('2030-01-07T13:00:00', TZ).toISOString();

const app = () => testApp({ now: () => NOW });

let owner: TestUser;
let other: TestUser;
let barber: TestUser;
let admin: TestUser;
let shopId: string;
let serviceId: string;
let bookingId: string;

type Route = { name: string; send: (cookie?: string) => request.Test; ownBooking: boolean };

const withCookie = (req: request.Test, cookie?: string) =>
  cookie ? req.set('Cookie', cookie) : req;
const routes = (): Route[] => [
  {
    name: 'POST /bookings',
    ownBooking: false,
    send: (c) =>
      withCookie(request(app()).post('/api/v1/bookings'), c).send({
        shopId,
        serviceIds: [serviceId],
        startsAt: START,
      }),
  },
  {
    name: 'GET /bookings/me',
    ownBooking: false,
    send: (c) => withCookie(request(app()).get('/api/v1/bookings/me'), c),
  },
  {
    name: 'GET /bookings/:id',
    ownBooking: true,
    send: (c) => withCookie(request(app()).get(`/api/v1/bookings/${bookingId}`), c),
  },
  {
    name: 'GET /bookings/:id/slots',
    ownBooking: true,
    send: (c) =>
      withCookie(request(app()).get(`/api/v1/bookings/${bookingId}/slots`), c).query({
        date: '2030-01-08',
      }),
  },
  {
    name: 'POST /bookings/:id/cancel',
    ownBooking: true,
    send: (c) =>
      withCookie(request(app()).post(`/api/v1/bookings/${bookingId}/cancel`), c).send({}),
  },
  {
    name: 'PATCH /bookings/:id',
    ownBooking: true,
    send: (c) =>
      withCookie(request(app()).patch(`/api/v1/bookings/${bookingId}`), c).send({
        startsAt: fromZonedTime('2030-01-08T13:00:00', TZ).toISOString(),
      }),
  },
];

describe.skipIf(!runDbTests)('bookings routes: roles and ownership (real database)', () => {
  beforeAll(async () => {
    owner = await createTestUser(PREFIX, 'customer', 'Role Owner');
    other = await createTestUser(PREFIX, 'customer', 'Role Other');
    barber = await createTestUser(PREFIX, 'barber');
    admin = await createTestUser(PREFIX, 'admin', 'Role Admin');
    const shop = await createPublicShop(PREFIX, {
      name: 'Role Cuts',
      city: `Roletown ${randomUUID().slice(0, 8)}`,
    });
    shopId = shop.shop.id;
    serviceId = shop.serviceIds[0]!;
    const res = await request(app())
      .post('/api/v1/bookings')
      .set('Cookie', owner.cookie)
      .send({ shopId, serviceIds: [serviceId], startsAt: START });
    expect(res.status).toBe(201);
    bookingId = (res.body as BookingDetail).id;
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  for (const route of routes()) {
    it(`${route.name}: 401 without cookie, 403 for barber and admin`, async () => {
      expect((await route.send()).status).toBe(401);
      expect((await route.send(barber.cookie)).status).toBe(403);
      expect((await route.send(admin.cookie)).status).toBe(403);
    });

    if (route.ownBooking) {
      it(`${route.name}: 403 for another customer's booking`, async () => {
        const res = await route.send(other.cookie);
        expect(res.status).toBe(403);
        expect(res.body).toMatchObject({ error: { code: 'FORBIDDEN' } });
      });
    }
  }
});
