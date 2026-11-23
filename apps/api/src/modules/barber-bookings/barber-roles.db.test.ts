import { randomUUID } from 'node:crypto';
import type { ApiErrorBody } from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

/**
 * Every barber booking route (Phase 3 review lesson: cover every route, not one per module):
 * 401 without a cookie, 403 for customer and admin, and for routes that take an id,
 * 403 NOT_OWNER for another shop's booking and 404 for an unknown id.
 */
const PREFIX = 'test+barberroles-';
const CITY = `Barberroles ${randomUUID().slice(0, 8)}`;
const NOW = pkt('2030-01-06', '08:00');

const app = () => testApp({ now: () => NOW });
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;

let own: PublicShopFixture;
let other: PublicShopFixture;
let customer: TestUser;
let admin: TestUser;
let otherBookingId: string;

type Route = {
  name: string;
  /** Builds the request for a booking id (ignored by routes without one). */
  send: (id: string) => request.Test;
  takesId: boolean;
};

const barberRoutes = (): Route[] => [
  {
    name: 'GET /barber/bookings',
    takesId: false,
    send: () => request(app()).get('/api/v1/barber/bookings'),
  },
  {
    name: 'GET /barber/bookings/calendar',
    takesId: false,
    send: () => request(app()).get('/api/v1/barber/bookings/calendar?date=2030-01-07'),
  },
  {
    name: 'POST /barber/bookings/walk-in',
    takesId: false,
    send: () =>
      request(app())
        .post('/api/v1/barber/bookings/walk-in')
        .send({ serviceIds: [randomUUID()], startsAt: '2030-01-07T08:00:00Z' }),
  },
  {
    name: 'GET /barber/dashboard',
    takesId: false,
    send: () => request(app()).get('/api/v1/barber/dashboard'),
  },
  {
    name: 'GET /barber/bookings/:id',
    takesId: true,
    send: (id) => request(app()).get(`/api/v1/barber/bookings/${id}`),
  },
  ...(['confirm', 'complete', 'no-show'] as const).map((action) => ({
    name: `POST /barber/bookings/:id/${action}`,
    takesId: true,
    send: (id: string) => request(app()).post(`/api/v1/barber/bookings/${id}/${action}`).send(),
  })),
  {
    name: 'POST /barber/bookings/:id/cancel',
    takesId: true,
    send: (id) =>
      request(app()).post(`/api/v1/barber/bookings/${id}/cancel`).send({ reason: 'Closed today' }),
  },
];

describe.skipIf(!runDbTests)('barber booking routes: roles and ownership (real database)', () => {
  beforeAll(async () => {
    own = await createPublicShop(PREFIX, { name: 'Own Cuts', city: CITY });
    other = await createPublicShop(PREFIX, { name: 'Rival Cuts', city: CITY });
    customer = await createTestUser(PREFIX, 'customer', 'Role Customer');
    admin = await createTestUser(PREFIX, 'admin', 'Role Admin');
    otherBookingId = await insertTestBooking({
      shopId: other.shop.id,
      staffId: other.ownerStaffId,
      serviceId: other.serviceIds[0]!,
      start: pkt('2030-01-07', '10:00'),
      status: 'pending',
      customerId: customer.id,
    });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  for (const route of barberRoutes()) {
    describe(route.name, () => {
      it('401 without a cookie', async () => {
        const res = await route.send(otherBookingId);
        expect(res.status).toBe(401);
      });

      it('403 for customer and admin', async () => {
        for (const user of [customer, admin]) {
          const res = await route.send(otherBookingId).set('Cookie', user.cookie);
          expect({ role: user.role, status: res.status }).toEqual({ role: user.role, status: 403 });
          expect(codeOf(res)).toBe('FORBIDDEN');
        }
      });

      if (route.takesId) {
        it("403 NOT_OWNER for another shop's booking", async () => {
          const res = await route.send(otherBookingId).set('Cookie', own.user.cookie);
          expect(res.status).toBe(403);
          expect(codeOf(res)).toBe('NOT_OWNER');
        });

        it('400 VALIDATION_ERROR for a malformed id', async () => {
          const res = await route.send('not-a-uuid').set('Cookie', own.user.cookie);
          expect(res.status).toBe(400);
          expect(codeOf(res)).toBe('VALIDATION_ERROR');
        });

        it('404 for an unknown id', async () => {
          const res = await route.send(randomUUID()).set('Cookie', own.user.cookie);
          expect(res.status).toBe(404);
          expect(codeOf(res)).toBe('NOT_FOUND');
        });
      }
    });
  }
});
