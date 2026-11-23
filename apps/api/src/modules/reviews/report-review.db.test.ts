import { randomUUID } from 'node:crypto';
import type { ApiErrorBody } from '@barber/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { reviewReports, reviews } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { insertTestReview } from '../../test/reviews';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { listReportedReviews } from './report-repository';

const PREFIX = 'test+reportreview-';
const CITY = `Reportreview ${randomUUID().slice(0, 8)}`;

const codeOf = (res: request.Response) => (res.body as ApiErrorBody).error.code;
const report = (id: string, user: TestUser | null, body: object = { reason: 'spam' }) => {
  const req = request(testApp()).post(`/api/v1/reviews/${id}/report`).send(body);
  return user ? req.set('Cookie', user.cookie) : req;
};
const countOf = async (id: string) => {
  const [row] = await db.select({ n: reviews.reportCount }).from(reviews).where(eq(reviews.id, id));
  return row!.n;
};

let shop: PublicShopFixture;
let author: TestUser;
let reporter: TestUser;
let secondReporter: TestUser;
let admin: TestUser;

describe.skipIf(!runDbTests)('POST /reviews/:id/report (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Report Cuts', city: CITY });
    author = await createTestUser(PREFIX, 'customer', 'Review Author');
    reporter = await createTestUser(PREFIX, 'customer', 'Reporter One');
    secondReporter = await createTestUser(PREFIX, 'customer', 'Reporter Two');
    admin = await createTestUser(PREFIX, 'admin', 'Report Admin');
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('customer reports a review: 201, row inserted, report_count 1', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    const res = await report(id, reporter);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ reported: true });
    expect(await countOf(id)).toBe(1);
    const rows = await db
      .select({ userId: reviewReports.userId })
      .from(reviewReports)
      .where(eq(reviewReports.reviewId, id));
    expect(rows).toEqual([{ userId: reporter.id }]);
  });

  it('barber and admin can report', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 2 });
    const otherBarber = await createPublicShop(PREFIX, { name: 'Rival Cuts', city: CITY });
    expect((await report(id, otherBarber.user)).status).toBe(201);
    expect((await report(id, admin)).status).toBe(201);
    expect(await countOf(id)).toBe(2);
  });

  it('409 ALREADY_REPORTED on a second report and count stays 1', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    expect((await report(id, reporter)).status).toBe(201);
    const res = await report(id, reporter, { reason: 'fake' });
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('ALREADY_REPORTED');
    expect(await countOf(id)).toBe(1);
  });

  it('two users give report_count 2', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    await report(id, reporter);
    await report(id, secondReporter, { reason: 'offensive' });
    expect(await countOf(id)).toBe(2);
  });

  it('403 for reporting own review', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 5 });
    const res = await report(id, author);
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('FORBIDDEN');
    expect(await countOf(id)).toBe(0);
  });

  it('404 for a hidden review', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1, isHidden: true });
    const res = await report(id, reporter);
    expect(res.status).toBe(404);
    expect(codeOf(res)).toBe('NOT_FOUND');
  });

  it('404 for a review of a suspended shop', async () => {
    const suspended = await createPublicShop(PREFIX, {
      name: 'Suspended Cuts',
      city: CITY,
      status: 'suspended',
    });
    const id = await insertTestReview(suspended, author.id, { rating: 1 });
    expect((await report(id, reporter)).status).toBe(404);
  });

  it('barber reports own shop review while shop is pending', async () => {
    const pending = await createPublicShop(PREFIX, {
      name: 'Pending Cuts',
      city: CITY,
      status: 'pending',
    });
    const id = await insertTestReview(pending, author.id, { rating: 1 });
    expect((await report(id, reporter)).status).toBe(404);
    expect((await report(id, pending.user)).status).toBe(201);
  });

  it('404 for an unknown id and 400 for a malformed one', async () => {
    expect((await report(randomUUID(), reporter)).status).toBe(404);
    const res = await report('not-a-uuid', reporter);
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('400 for an unknown reason', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    expect((await report(id, reporter, { reason: 'rude' })).status).toBe(400);
  });

  it('400 for other without details', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    const res = await report(id, reporter, { reason: 'other' });
    expect(res.status).toBe(400);
    expect(codeOf(res)).toBe('VALIDATION_ERROR');
  });

  it('stores label and details in reason', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    await report(id, reporter, { reason: 'other', details: 'Mentions a different shop' });
    await report(id, secondReporter, { reason: 'spam' });
    const rows = await db
      .select({ userId: reviewReports.userId, reason: reviewReports.reason })
      .from(reviewReports)
      .where(eq(reviewReports.reviewId, id));
    expect(rows).toEqual(
      expect.arrayContaining([
        { userId: reporter.id, reason: 'Other: Mentions a different shop' },
        { userId: secondReporter.id, reason: 'Spam or advertising' },
      ]),
    );
  });

  it('401 without a cookie', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 1 });
    expect((await report(id, null)).status).toBe(401);
  });

  it('reported review is returned by the moderation query', async () => {
    const once = await insertTestReview(shop, author.id, { rating: 2 });
    const twice = await insertTestReview(shop, author.id, { rating: 1 });
    const hidden = await insertTestReview(shop, author.id, { rating: 1 });
    await report(once, reporter);
    await report(twice, reporter);
    await report(twice, secondReporter);
    await report(hidden, reporter);
    await db.update(reviews).set({ isHidden: true }).where(eq(reviews.id, hidden));

    const queue = await listReportedReviews(db, { page: 1, limit: 50 });
    const ids = queue.map((r) => r.id);
    expect(ids).toContain(once);
    expect(ids).toContain(twice);
    expect(ids).not.toContain(hidden);
    expect(ids.indexOf(twice)).toBeLessThan(ids.indexOf(once));
    expect(queue.every((r) => r.reportCount > 0)).toBe(true);
  });
});
