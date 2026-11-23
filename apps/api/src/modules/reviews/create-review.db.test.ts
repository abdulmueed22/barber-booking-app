import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, BookingSummary, MyReview, Paginated } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, pool } from '../../db/client';
import { reviews } from '../../db/schema';
import { insertTestBooking, pkt } from '../../test/bookings';
import { runDbTests } from '../../test/db';
import { completedBooking, shopRating } from '../../test/reviews';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import type { ReviewEvents } from './events';

/** Makes the next rating recalculation throw, to prove the insert rolls back with it. */
const recalc = vi.hoisted(() => ({ failNext: false }));
vi.mock('./rating', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./rating')>();
  return {
    ...actual,
    recalcShopRating: (...args: Parameters<typeof actual.recalcShopRating>) => {
      if (recalc.failNext) {
        recalc.failNext = false;
        return Promise.reject(new Error('forced recalculation failure'));
      }
      return actual.recalcShopRating(...args);
    },
  };
});

const PREFIX = 'test+createreview-';
const CITY = `Createreview ${randomUUID().slice(0, 8)}`;

const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const post = (bookingId: string, user: TestUser, body: object, deps = {}) =>
  request(testApp(deps))
    .post(`/api/v1/bookings/${bookingId}/review`)
    .set('Cookie', user.cookie)
    .send(body);

let shop: PublicShopFixture;
let customer: TestUser;
let otherCustomer: TestUser;

describe.skipIf(!runDbTests)('POST /bookings/:id/review (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Review Cuts', city: CITY });
    customer = await createTestUser(PREFIX, 'customer', 'Ayesha Khan');
    otherCustomer = await createTestUser(PREFIX, 'customer', 'Other Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('creates a review for an own completed booking and returns 201 MyReview', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    const res = await post(bookingId, customer, { rating: 5, comment: '  Sharp fade  ' });
    expect(res.status).toBe(201);
    const review = res.body as MyReview;
    expect(review).toMatchObject({
      bookingId,
      rating: 5,
      comment: 'Sharp fade',
      isHidden: false,
      canEdit: true,
      barberReply: null,
      shop: { id: shop.shop.id, slug: shop.shop.slug, name: 'Review Cuts' },
      visit: { staffName: expect.any(String) as string, services: ['Haircut'] },
    });
    expect(new Date(review.editableUntil).getTime() - new Date(review.createdAt).getTime()).toBe(
      7 * 24 * 3600 * 1000,
    );
  });

  it('updates avg_rating and review_count in the same transaction', async () => {
    const before = await shopRating(shop.shop.id);
    const bookingId = await completedBooking(shop, customer.id);
    expect((await post(bookingId, customer, { rating: 1 })).status).toBe(201);
    const after = await shopRating(shop.shop.id);
    expect(after.count).toBe(before.count + 1);
    const visible = await db
      .select({ rating: reviews.rating })
      .from(reviews)
      .where(eq(reviews.shopId, shop.shop.id));
    const avg = visible.reduce((sum, r) => sum + r.rating, 0) / visible.length;
    expect(after.average).toBeCloseTo(Math.round(avg * 100) / 100, 2);
  });

  it('a failed rating update rolls back the review', async () => {
    const before = await shopRating(shop.shop.id);
    const bookingId = await completedBooking(shop, customer.id);
    recalc.failNext = true;
    const res = await post(bookingId, customer, { rating: 2 });
    expect(res.status).toBe(500);
    const rows = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.bookingId, bookingId));
    expect(rows).toHaveLength(0);
    expect(await shopRating(shop.shop.id)).toEqual(before);
  });

  it('403 REVIEW_NOT_ALLOWED for pending, confirmed, cancelled and no_show', async () => {
    for (const status of ['pending', 'confirmed', 'cancelled', 'no_show'] as const) {
      const bookingId = await insertTestBooking({
        shopId: shop.shop.id,
        staffId: shop.ownerStaffId,
        serviceId: shop.serviceIds[0]!,
        start: pkt(
          '2024-12-02',
          `${10 + ['pending', 'confirmed', 'cancelled', 'no_show'].indexOf(status)}:00`,
        ),
        status,
        customerId: customer.id,
        ...(status === 'cancelled' ? { cancel: { reason: 'Busy', by: 'customer' as const } } : {}),
      });
      const res = await post(bookingId, customer, { rating: 4 });
      expect({ status, code: res.status }).toEqual({ status, code: 403 });
      expect(codeOf(res)).toBe('REVIEW_NOT_ALLOWED');
      expect((res.body as ApiErrorBody).error.details).toEqual({ status });
    }
  });

  it('409 REVIEW_EXISTS on a second review', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    expect((await post(bookingId, customer, { rating: 4 })).status).toBe(201);
    const res = await post(bookingId, customer, { rating: 3 });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('REVIEW_EXISTS');
  });

  it('parallel double submit: one 201, one 409', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    const results = await Promise.all([
      post(bookingId, customer, { rating: 5 }),
      post(bookingId, customer, { rating: 5 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(codeOf(results.find((r) => r.status === 409)!)).toBe('REVIEW_EXISTS');
  });

  it("403 NOT_OWNER for another customer's booking", async () => {
    const bookingId = await completedBooking(shop, otherCustomer.id);
    const res = await post(bookingId, customer, { rating: 5 });
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('NOT_OWNER');
  });

  it('403 NOT_OWNER for a walk-in booking', async () => {
    const bookingId = await completedBooking(shop, null);
    const res = await post(bookingId, customer, { rating: 5 });
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('NOT_OWNER');
  });

  it('404 for an unknown booking', async () => {
    const res = await post(randomUUID(), customer, { rating: 5 });
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('NOT_FOUND');
  });

  it('400 for rating 0, 6 and 4.5', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    for (const rating of [0, 6, 4.5]) {
      const res = await post(bookingId, customer, { rating });
      expect({ rating, status: res.status }).toEqual({ rating, status: 400 });
      expect(codeOf(res)).toBe('VALIDATION_ERROR');
    }
  });

  it('400 for a 1001-character comment', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    const res = await post(bookingId, customer, { rating: 5, comment: 'a'.repeat(1001) });
    expect(res.status).toBe(400);
  });

  it('shop_id comes from the booking, not the body', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    const res = await post(bookingId, customer, { rating: 5, shopId: randomUUID() });
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('GET /bookings/me shows canReview before and review after', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    const findIt = async () => {
      const res = await request(testApp())
        .get('/api/v1/bookings/me?tab=past&limit=50')
        .set('Cookie', customer.cookie);
      expect(res.status).toBe(200);
      return (res.body as Paginated<BookingSummary>).data.find((b) => b.id === bookingId)!;
    };
    expect(await findIt()).toMatchObject({ canReview: true, review: null });
    const created = (await post(bookingId, customer, { rating: 4 })).body as MyReview;
    expect(await findIt()).toMatchObject({
      canReview: false,
      review: { id: created.id, rating: 4, canEdit: true },
    });

    const detail = await request(testApp())
      .get(`/api/v1/bookings/${bookingId}`)
      .set('Cookie', customer.cookie);
    expect(detail.body).toMatchObject({ canReview: false, review: { id: created.id } });
  });

  it('the public shop route shows the new average and count', async () => {
    const before = await shopRating(shop.shop.id);
    const bookingId = await completedBooking(shop, customer.id);
    expect((await post(bookingId, customer, { rating: 5 })).status).toBe(201);
    const res = await request(testApp()).get(`/api/v1/shops/${shop.shop.slug}`);
    expect(res.status).toBe(200);
    const after = await shopRating(shop.shop.id);
    expect(after.count).toBe(before.count + 1);
    expect(res.body).toMatchObject({ reviewCount: after.count, avgRating: after.average });
  });

  it('never returns customer_id', async () => {
    const bookingId = await completedBooking(shop, customer.id);
    const res = await post(bookingId, customer, { rating: 5 });
    const json = JSON.stringify(res.body);
    expect(json).not.toContain(customer.id);
    expect(json).not.toMatch(/customer_?id/i);
  });

  it('event error does not fail the request', async () => {
    const created = vi.fn(() => Promise.reject(new Error('mail down')));
    const events: ReviewEvents = { created, replied: () => Promise.resolve() };
    const bookingId = await completedBooking(shop, customer.id);
    const res = await post(bookingId, customer, { rating: 5 }, { reviewEvents: events });
    expect(res.status).toBe(201);
    expect(created).toHaveBeenCalledWith({
      id: (res.body as MyReview).id,
      shopId: shop.shop.id,
      rating: 5,
    });
  });
});
