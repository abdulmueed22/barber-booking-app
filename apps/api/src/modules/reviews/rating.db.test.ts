import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { runDbTests } from '../../test/db';
import { completedBooking, insertTestReview, shopRating } from '../../test/reviews';
import { createPublicShop, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { recalcShopRating } from './rating';

const PREFIX = 'test+reviewrating-';
const CITY = `Reviewrating ${randomUUID().slice(0, 8)}`;

const newShop = (name: string) => createPublicShop(PREFIX, { name, city: CITY });
const recalc = (shopId: string) => db.transaction((tx) => recalcShopRating(tx, shopId));

let customer: TestUser;

describe.skipIf(!runDbTests)('recalcShopRating (real database)', () => {
  beforeAll(async () => {
    customer = await createTestUser(PREFIX, 'customer', 'Rating Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('recalc ignores hidden reviews', async () => {
    const shop = await newShop('Hidden Cuts');
    await insertTestReview(shop, customer.id, { rating: 5 });
    await insertTestReview(shop, customer.id, { rating: 1, isHidden: true });
    expect(await recalc(shop.shop.id)).toEqual({ average: 5, count: 1 });
    expect(await shopRating(shop.shop.id)).toEqual({ average: 5, count: 1 });
  });

  it('recalc with no visible reviews gives 0 and 0', async () => {
    const shop = await createPublicShop(PREFIX, {
      name: 'Empty Cuts',
      city: CITY,
      avgRating: 4.5,
      reviewCount: 3,
    });
    await insertTestReview(shop, customer.id, { rating: 2, isHidden: true });
    expect(await recalc(shop.shop.id)).toEqual({ average: 0, count: 0 });
  });

  it('average rounds to 2 decimals', async () => {
    const shop = await newShop('Round Cuts');
    for (const rating of [5, 4, 4]) await insertTestReview(shop, customer.id, { rating });
    expect(await recalc(shop.shop.id)).toEqual({ average: 4.33, count: 3 });
  });

  it('two parallel reviews on one shop give review_count 2', async () => {
    const shop = await newShop('Parallel Cuts');
    const second = await createTestUser(PREFIX, 'customer', 'Second Customer');
    const [a, b] = await Promise.all([
      completedBooking(shop, customer.id),
      completedBooking(shop, second.id),
    ]);
    const results = await Promise.all([
      request(testApp())
        .post(`/api/v1/bookings/${a}/review`)
        .set('Cookie', customer.cookie)
        .send({ rating: 5 }),
      request(testApp())
        .post(`/api/v1/bookings/${b}/review`)
        .set('Cookie', second.cookie)
        .send({ rating: 2 }),
    ]);
    expect(results.map((r) => r.status)).toEqual([201, 201]);
    expect(await shopRating(shop.shop.id)).toEqual({ average: 3.5, count: 2 });
  });
});
