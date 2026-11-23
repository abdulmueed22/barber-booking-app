import { randomUUID } from 'node:crypto';
import type { ApiErrorBody, MyReview, Paginated } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { reviews } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { insertTestReview, shopRating } from '../../test/reviews';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { recalcShopRating } from './rating';

const PREFIX = 'test+myreviews-';
const CITY = `Myreviews ${randomUUID().slice(0, 8)}`;
const DAY = 86_400_000;
const NOW = new Date('2030-03-10T10:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);

const app = (now = NOW) => testApp({ now: () => now });
const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const listMine = (user: TestUser, query = '') =>
  request(app()).get(`/api/v1/reviews/me${query}`).set('Cookie', user.cookie);
const patch = (id: string, user: TestUser, body: object, now = NOW) =>
  request(app(now)).patch(`/api/v1/reviews/${id}`).set('Cookie', user.cookie).send(body);
const recalc = (shopId: string) => db.transaction((tx) => recalcShopRating(tx, shopId));

let shop: PublicShopFixture;
let customer: TestUser;
let otherCustomer: TestUser;

describe.skipIf(!runDbTests)('GET /reviews/me and PATCH /reviews/:id (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'My Review Cuts', city: CITY });
    customer = await createTestUser(PREFIX, 'customer', 'Bilal Ahmed');
    otherCustomer = await createTestUser(PREFIX, 'customer', 'Other Customer');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  describe('list', () => {
    let lister: TestUser;
    const ids: Record<'old' | 'recent' | 'hidden', string> = { old: '', recent: '', hidden: '' };

    beforeAll(async () => {
      lister = await createTestUser(PREFIX, 'customer', 'List Customer');
      ids.old = await insertTestReview(shop, lister.id, { rating: 3, createdAt: daysAgo(20) });
      ids.recent = await insertTestReview(shop, lister.id, {
        rating: 5,
        comment: 'Clean lines',
        createdAt: daysAgo(2),
        barberReply: 'Thank you!',
        barberRepliedAt: daysAgo(1),
      });
      ids.hidden = await insertTestReview(shop, lister.id, {
        rating: 1,
        createdAt: daysAgo(5),
        isHidden: true,
      });
      await insertTestReview(shop, otherCustomer.id, { rating: 4, createdAt: daysAgo(1) });
    });

    it('lists own reviews newest first with shop and visit', async () => {
      const res = await listMine(lister);
      expect(res.status).toBe(200);
      const page = res.body as Paginated<MyReview>;
      expect(page.data.map((r) => r.id)).toEqual([ids.recent, ids.hidden, ids.old]);
      expect(page.data[0]).toMatchObject({
        rating: 5,
        comment: 'Clean lines',
        canEdit: true,
        barberReply: 'Thank you!',
        shop: { id: shop.shop.id, name: 'My Review Cuts', timezone: 'Asia/Karachi' },
        visit: { services: ['Haircut'] },
      });
      expect(page.data[2]).toMatchObject({ canEdit: false });
    });

    it('includes hidden reviews with isHidden true', async () => {
      const page = (await listMine(lister)).body as Paginated<MyReview>;
      expect(page.data.find((r) => r.id === ids.hidden)).toMatchObject({
        isHidden: true,
        canEdit: false,
      });
    });

    it("never lists another customer's reviews", async () => {
      const page = (await listMine(lister)).body as Paginated<MyReview>;
      expect(page.data).toHaveLength(3);
      expect(JSON.stringify(page)).not.toContain(otherCustomer.id);
      expect(JSON.stringify(page)).not.toContain(lister.id);
    });

    it('paginates with total', async () => {
      const page = (await listMine(lister, '?limit=2&page=2')).body as Paginated<MyReview>;
      expect(page.meta).toEqual({ page: 2, limit: 2, total: 3 });
      expect(page.data.map((r) => r.id)).toEqual([ids.old]);
    });

    it('400 for a bad query', async () => {
      expect((await listMine(lister, '?limit=0')).status).toBe(400);
    });
  });

  describe('edit', () => {
    it('edits rating and recalculates the shop', async () => {
      const editShop = await createPublicShop(PREFIX, { name: 'Edit Cuts', city: CITY });
      const id = await insertTestReview(editShop, customer.id, {
        rating: 2,
        createdAt: daysAgo(1),
      });
      await recalc(editShop.shop.id);
      const res = await patch(id, customer, { rating: 4 });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id, rating: 4, canEdit: true });
      expect(await shopRating(editShop.shop.id)).toEqual({ average: 4, count: 1 });
    });

    it('edits comment only and leaves avg_rating unchanged', async () => {
      const editShop = await createPublicShop(PREFIX, { name: 'Comment Cuts', city: CITY });
      const id = await insertTestReview(editShop, customer.id, {
        rating: 3,
        createdAt: daysAgo(1),
      });
      // Deliberately out of date: a comment-only edit must not recalculate.
      const res = await patch(id, customer, { comment: 'Better than I said' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ rating: 3, comment: 'Better than I said' });
      expect(await shopRating(editShop.shop.id)).toEqual({ average: 0, count: 0 });
    });

    it('clears the comment with null', async () => {
      const id = await insertTestReview(shop, customer.id, {
        rating: 4,
        comment: 'Too long a wait',
        createdAt: daysAgo(1),
      });
      const res = await patch(id, customer, { comment: null });
      expect(res.status).toBe(200);
      expect((res.body as MyReview).comment).toBeNull();
    });

    it('409 REVIEW_EDIT_CLOSED after 7 days', async () => {
      const createdAt = daysAgo(3);
      const id = await insertTestReview(shop, customer.id, { rating: 4, createdAt });
      const late = new Date(createdAt.getTime() + 7 * DAY + 1);
      const res = await patch(id, customer, { rating: 5 }, late);
      expect(res.status).toBe(409);
      expect(codeOf(res)).toBe('REVIEW_EDIT_CLOSED');
      expect((res.body as ApiErrorBody).error.details).toEqual({
        editableUntil: new Date(createdAt.getTime() + 7 * DAY).toISOString(),
      });
    });

    it('409 REVIEW_HIDDEN', async () => {
      const id = await insertTestReview(shop, customer.id, {
        rating: 1,
        createdAt: daysAgo(1),
        isHidden: true,
      });
      const res = await patch(id, customer, { rating: 2 });
      expect(res.status).toBe(409);
      expect(codeOf(res)).toBe('REVIEW_HIDDEN');
    });

    it("403 NOT_OWNER for another customer's review", async () => {
      const id = await insertTestReview(shop, otherCustomer.id, {
        rating: 4,
        createdAt: daysAgo(1),
      });
      const res = await patch(id, customer, { rating: 1 });
      expect(res.status).toBe(403);
      expect(codeOf(res)).toBe('NOT_OWNER');
    });

    it('404 for an unknown id', async () => {
      const res = await patch(randomUUID(), customer, { rating: 1 });
      expect(res.status).toBe(404);
      expect(codeOf(res)).toBe('NOT_FOUND');
    });

    it('400 for an empty body', async () => {
      const id = await insertTestReview(shop, customer.id, { rating: 4, createdAt: daysAgo(1) });
      const res = await patch(id, customer, {});
      expect(res.status).toBe(400);
      expect(codeOf(res)).toBe('VALIDATION_ERROR');
    });

    it('barber reply survives an edit', async () => {
      const id = await insertTestReview(shop, customer.id, {
        rating: 2,
        createdAt: daysAgo(1),
        barberReply: 'Sorry about the wait',
        barberRepliedAt: daysAgo(0.5),
      });
      const res = await patch(id, customer, { rating: 4, comment: 'They made it right' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ barberReply: 'Sorry about the wait' });
      const [row] = await db
        .select({ reply: reviews.barberReply })
        .from(reviews)
        .where(eq(reviews.id, id));
      expect(row!.reply).toBe('Sorry about the wait');
    });
  });
});
