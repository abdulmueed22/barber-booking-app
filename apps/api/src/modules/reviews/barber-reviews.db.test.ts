import { randomUUID } from 'node:crypto';
import type {
  ApiErrorBody,
  BarberReview,
  BarberReviewsResponse,
  Paginated,
  PublicReview,
} from '@barber/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { runDbTests } from '../../test/db';
import { insertTestReview, shopRating } from '../../test/reviews';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { recalcShopRating } from './rating';

const PREFIX = 'test+barberreviews-';
const CITY = `Barberreviews ${randomUUID().slice(0, 8)}`;

const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const list = (user: TestUser, query = '') =>
  request(testApp()).get(`/api/v1/barber/reviews${query}`).set('Cookie', user.cookie);
const reply = (id: string, user: TestUser, text: string, method: 'post' | 'patch' = 'post') =>
  request(testApp())
    [method](`/api/v1/barber/reviews/${id}/reply`)
    .set('Cookie', user.cookie)
    .send({ reply: text });
const recalc = (shopId: string) => db.transaction((tx) => recalcShopRating(tx, shopId));

let own: PublicShopFixture;
let other: PublicShopFixture;
let customer: TestUser;
const ids = { five: '', fourReplied: '', two: '', hidden: '', otherShop: '' };

describe.skipIf(!runDbTests)('barber reviews and replies (real database)', () => {
  beforeAll(async () => {
    own = await createPublicShop(PREFIX, { name: 'Own Review Cuts', city: CITY });
    other = await createPublicShop(PREFIX, { name: 'Other Review Cuts', city: CITY });
    customer = await createTestUser(PREFIX, 'customer', 'Sana Malik');
    const day = (n: number) => new Date(Date.now() - n * 86_400_000);
    ids.five = await insertTestReview(own, customer.id, {
      rating: 5,
      comment: 'Best fade',
      createdAt: day(1),
    });
    ids.fourReplied = await insertTestReview(own, customer.id, {
      rating: 4,
      createdAt: day(2),
      barberReply: 'Thanks!',
      barberRepliedAt: day(1),
    });
    ids.two = await insertTestReview(own, customer.id, { rating: 2, createdAt: day(3) });
    ids.hidden = await insertTestReview(own, customer.id, {
      rating: 1,
      createdAt: day(4),
      isHidden: true,
    });
    ids.otherShop = await insertTestReview(other, customer.id, { rating: 3, createdAt: day(1) });
    await recalc(own.shop.id);
    await recalc(other.shop.id);
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('lists only own shop reviews', async () => {
    const res = await list(own.user);
    expect(res.status).toBe(200);
    const body = res.body as BarberReviewsResponse;
    expect(body.data.map((r) => r.id)).toEqual([ids.five, ids.fourReplied, ids.two, ids.hidden]);
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 4 });
    expect(body.data[0]).toMatchObject({
      customerName: 'Sana Malik',
      comment: 'Best fade',
      canReply: true,
      canEditReply: false,
      visit: { services: ['Haircut'] },
    });
  });

  it('includes hidden reviews flagged', async () => {
    const body = (await list(own.user)).body as BarberReviewsResponse;
    expect(body.data.find((r) => r.id === ids.hidden)).toMatchObject({
      isHidden: true,
      canReply: false,
      canEditReply: false,
    });
  });

  it('filters unreplied and replied', async () => {
    const unreplied = (await list(own.user, '?reply=unreplied')).body as BarberReviewsResponse;
    expect(unreplied.data.map((r) => r.id)).toEqual([ids.five, ids.two, ids.hidden]);
    const replied = (await list(own.user, '?reply=replied')).body as BarberReviewsResponse;
    expect(replied.data.map((r) => r.id)).toEqual([ids.fourReplied]);
  });

  it('filters by rating', async () => {
    const body = (await list(own.user, '?rating=2')).body as BarberReviewsResponse;
    expect(body.data.map((r) => r.id)).toEqual([ids.two]);
    const none = (await list(own.user, '?rating=3&reply=unreplied')).body as BarberReviewsResponse;
    expect(none.data).toEqual([]);
  });

  it('summary counts non-hidden only and ignores filters', async () => {
    const body = (await list(own.user, '?rating=5')).body as BarberReviewsResponse;
    expect(body.summary).toEqual({
      average: 3.67,
      count: 3,
      distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 1 },
      unreplied: 2,
    });
  });

  it('summary average equals shops.avg_rating', async () => {
    const body = (await list(own.user)).body as BarberReviewsResponse;
    const rating = await shopRating(own.shop.id);
    expect({ average: body.summary.average, count: body.summary.count }).toEqual(rating);
  });

  it('posts a reply and the public reviews route shows it', async () => {
    const fresh = await insertTestReview(own, customer.id, { rating: 5 });
    const res = await reply(fresh, own.user, '  Thank you, see you soon  ');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: fresh,
      barberReply: 'Thank you, see you soon',
      canReply: false,
      canEditReply: true,
    });
    expect((res.body as BarberReview).barberRepliedAt).not.toBeNull();
    const pub = await request(testApp()).get(`/api/v1/shops/${own.shop.id}/reviews?limit=50`);
    expect(pub.status).toBe(200);
    expect((pub.body as Paginated<PublicReview>).data.find((r) => r.id === fresh)).toMatchObject({
      barberReply: 'Thank you, see you soon',
    });
  });

  it('409 REPLY_EXISTS on a second post', async () => {
    const res = await reply(ids.fourReplied, own.user, 'Again');
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('REPLY_EXISTS');
  });

  it('parallel replies: exactly one succeeds', async () => {
    const fresh = await insertTestReview(own, customer.id, { rating: 4 });
    const results = await Promise.all([
      reply(fresh, own.user, 'First tab'),
      reply(fresh, own.user, 'Second tab'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('edits a reply', async () => {
    const fresh = await insertTestReview(own, customer.id, {
      rating: 3,
      barberReply: 'Sorry',
      barberRepliedAt: new Date(),
    });
    const res = await reply(fresh, own.user, 'Sorry about the wait, next one is on us', 'patch');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ barberReply: 'Sorry about the wait, next one is on us' });
  });

  it('409 NO_REPLY when editing nothing', async () => {
    const res = await reply(ids.two, own.user, 'Edit nothing', 'patch');
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('NO_REPLY');
  });

  it('409 REVIEW_HIDDEN for a hidden review', async () => {
    for (const method of ['post', 'patch'] as const) {
      const res = await reply(ids.hidden, own.user, 'Hello', method);
      expect({ method, status: res.status }).toEqual({ method, status: 409 });
      expect(codeOf(res)).toBe('REVIEW_HIDDEN');
    }
  });

  it("403 NOT_OWNER for another shop's review", async () => {
    const res = await reply(ids.otherShop, own.user, 'Not mine');
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('NOT_OWNER');
  });

  it('400 for a 1-character reply', async () => {
    const res = await reply(ids.two, own.user, ' a ');
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('404 NO_SHOP for a barber without a shop', async () => {
    const shopless = await createTestUser(PREFIX, 'barber', 'No Shop Barber');
    const res = await list(shopless);
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('NO_SHOP');
    expect(codeOf(await reply(ids.two, shopless, 'Hello'))).toBe('NO_SHOP');
  });

  it('reply does not change avg_rating', async () => {
    const before = await shopRating(own.shop.id);
    const fresh = await insertTestReview(own, customer.id, { rating: 1 });
    expect((await reply(fresh, own.user, 'We will do better')).status).toBe(201);
    expect(await shopRating(own.shop.id)).toEqual(before);
  });

  it('never returns report_count or customer_id', async () => {
    const json = JSON.stringify((await list(own.user)).body);
    expect(json).not.toMatch(/report_?count/i);
    expect(json).not.toMatch(/customer_?id/i);
    expect(json).not.toContain(customer.id);
  });
});
