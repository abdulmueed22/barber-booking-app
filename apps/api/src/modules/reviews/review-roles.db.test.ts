import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, UserRole } from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { completedBooking, insertTestReview } from '../../test/reviews';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

/**
 * Every Phase 7 route (Phase 3 review lesson: cover every route): 401 without a cookie, 403 for each denied
 * role, and for routes that take an id: 403 NOT_OWNER for another owner's resource, 400 for a malformed id,
 * 404 for an unknown id.
 */
const PREFIX = 'test+reviewroles-';
const CITY = `Reviewroles ${randomUUID().slice(0, 8)}`;
const NOW = pkt('2030-01-06', '08:00');

const app = () => testApp({ now: () => NOW });
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;

let shop: PublicShopFixture;
const users = {} as Record<'customer' | 'otherCustomer' | 'barber' | 'admin', TestUser>;
/** Ids of resources owned by someone other than the user making the NOT_OWNER request. */
const foreign = { bookingId: '', reviewId: '', otherShopReviewId: '' };

type Route = {
  name: string;
  send: (id: string) => request.Test;
  denied: UserRole[];
  /** The id of another owner's resource, and who asks for it. Omitted for routes without an id. */
  notOwner?: { id: () => string; as: () => TestUser };
};

const routes = (): Route[] => [
  {
    name: 'POST /bookings/:id/review',
    send: (id) => request(app()).post(`/api/v1/bookings/${id}/review`).send({ rating: 5 }),
    denied: ['barber', 'admin'],
    notOwner: { id: () => foreign.bookingId, as: () => users.customer },
  },
  {
    name: 'GET /reviews/me',
    send: () => request(app()).get('/api/v1/reviews/me'),
    denied: ['barber', 'admin'],
  },
  {
    name: 'PATCH /reviews/:id',
    send: (id) => request(app()).patch(`/api/v1/reviews/${id}`).send({ rating: 4 }),
    denied: ['barber', 'admin'],
    notOwner: { id: () => foreign.reviewId, as: () => users.customer },
  },
  {
    name: 'GET /barber/reviews',
    send: () => request(app()).get('/api/v1/barber/reviews'),
    denied: ['customer', 'admin'],
  },
  ...(['post', 'patch'] as const).map((method) => ({
    name: `${method.toUpperCase()} /barber/reviews/:id/reply`,
    send: (id: string) =>
      request(app())[method](`/api/v1/barber/reviews/${id}/reply`).send({ reply: 'Thanks!' }),
    denied: ['customer', 'admin'] as UserRole[],
    notOwner: { id: () => foreign.otherShopReviewId, as: () => users.barber },
  })),
  {
    // Any logged-in role may report; the 403 case is one's own review (report-review.db.test.ts).
    name: 'POST /reviews/:id/report',
    send: (id) => request(app()).post(`/api/v1/reviews/${id}/report`).send({ reason: 'spam' }),
    denied: [],
  },
];

const userOfRole = (role: UserRole) =>
  role === 'barber' ? users.barber : role === 'admin' ? users.admin : users.customer;

describe.skipIf(!runDbTests)('review routes: roles and ownership (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Role Review Cuts', city: CITY });
    users.barber = shop.user;
    users.customer = await createTestUser(PREFIX, 'customer', 'Role Customer');
    users.otherCustomer = await createTestUser(PREFIX, 'customer', 'Other Customer');
    users.admin = await createTestUser(PREFIX, 'admin', 'Role Admin');
    foreign.bookingId = await completedBooking(shop, users.otherCustomer.id);
    foreign.reviewId = await insertTestReview(shop, users.otherCustomer.id, {
      rating: 4,
      createdAt: NOW,
    });
    const otherShop = await createPublicShop(PREFIX, { name: 'Other Role Cuts', city: CITY });
    foreign.otherShopReviewId = await insertTestReview(otherShop, users.otherCustomer.id, {
      rating: 3,
    });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  for (const route of routes()) {
    describe(route.name, () => {
      it('401 without a cookie', async () => {
        const res = await route.send(randomUUID());
        expect(res.status).toBe(401);
      });

      it.skipIf(route.denied.length === 0)(`403 for ${route.denied.join(' and ')}`, async () => {
        for (const role of route.denied) {
          const res = await route.send(randomUUID()).set('Cookie', userOfRole(role).cookie);
          expect({ role, status: res.status }).toEqual({ role, status: 403 });
          expect(codeOf(res)).toBe('FORBIDDEN');
        }
      });

      const notOwner = route.notOwner;
      if (notOwner) {
        it("403 NOT_OWNER for another owner's resource", async () => {
          const res = await route.send(notOwner.id()).set('Cookie', notOwner.as().cookie);
          expect(res.status).toBe(403);
          expect(codeOf(res)).toBe('NOT_OWNER');
        });

        it('400 VALIDATION_ERROR for a malformed id', async () => {
          const res = await route.send('not-a-uuid').set('Cookie', notOwner.as().cookie);
          expect(res.status).toBe(400);
          expect(codeOf(res)).toBe('VALIDATION_ERROR');
        });

        it('404 for an unknown id', async () => {
          const res = await route.send(randomUUID()).set('Cookie', notOwner.as().cookie);
          expect(res.status).toBe(404);
        });
      }
    });
  }
});
