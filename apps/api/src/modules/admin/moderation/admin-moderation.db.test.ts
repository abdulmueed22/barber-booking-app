import { randomUUID } from 'node:crypto';
import type {
  AdminPhotoItem,
  AdminPhotoList,
  AdminReviewItem,
  AdminReviewList,
} from '@barber/shared';
import { and, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../../db/client';
import { adminLogs, reviewReports, reviews, shopPhotos } from '../../../db/schema';
import { runDbTests } from '../../../test/db';
import { codeOf, detailsOf } from '../../../test/http';
import { insertTestReview, shopRating } from '../../../test/reviews';
import { createPublicShop, testApp, type PublicShopFixture } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';

const PREFIX = 'test+admin-mod-';
const CITY = `Modville ${randomUUID().slice(0, 8)}`;

let admin: TestUser;
let author: TestUser;
let reporters: TestUser[];
let shop: PublicShopFixture;

/** A report by `reporter` at `at`, with `report_count + 1` like the Phase 7 route. */
async function report(reviewId: string, reporter: TestUser, at = new Date(), reason = 'spam') {
  await db.insert(reviewReports).values({ reviewId, userId: reporter.id, reason, createdAt: at });
  await db
    .update(reviews)
    .set({ reportCount: sql`${reviews.reportCount} + 1` })
    .where(eq(reviews.id, reviewId));
}

const patchReview = (id: string, body: object) =>
  request(testApp()).patch(`/api/v1/admin/reviews/${id}`).set('Cookie', admin.cookie).send(body);

const patchPhoto = (id: string, body: object) =>
  request(testApp()).patch(`/api/v1/admin/photos/${id}`).set('Cookie', admin.cookie).send(body);

async function queue(): Promise<AdminReviewItem[]> {
  const res = await request(testApp())
    .get('/api/v1/admin/reviews?view=reported&limit=50')
    .set('Cookie', admin.cookie);
  expect(res.status).toBe(200);
  return (res.body as AdminReviewList).data;
}

async function publicReviewIds(s: PublicShopFixture): Promise<string[]> {
  const res = await request(testApp()).get(`/api/v1/shops/${s.shop.id}/reviews?limit=50`);
  return (res.body as { data: { id: string }[] }).data.map((r) => r.id);
}

describe.skipIf(!runDbTests)('admin moderation (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Mod Admin');
    author = await createTestUser(PREFIX, 'customer', 'Review Author');
    reporters = await Promise.all(
      [1, 2, 3].map((n) => createTestUser(PREFIX, 'customer', `Reporter ${n}`)),
    );
    shop = await createPublicShop(PREFIX, { name: 'Moderated Cuts', city: CITY });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('reported queue lists reported visible reviews, most new reports first (closes 7.4)', async () => {
    const once = await insertTestReview(shop, author.id, { rating: 2, comment: 'meh' });
    const twice = await insertTestReview(shop, author.id, { rating: 1, comment: 'bad' });
    const clean = await insertTestReview(shop, author.id, { rating: 5 });
    await report(once, reporters[0]!);
    await report(twice, reporters[0]!);
    await report(twice, reporters[1]!, new Date(), 'offensive');

    const items = await queue();
    const ids = items.map((r) => r.id);
    expect(ids).toContain(once);
    expect(ids).not.toContain(clean);
    expect(ids.indexOf(twice)).toBeLessThan(ids.indexOf(once));
    const item = items.find((r) => r.id === twice)!;
    expect(item).toMatchObject({ reportCount: 2, newReportCount: 2, shop: { id: shop.shop.id } });
    expect(item.reports.map((r) => r.reason).sort()).toEqual(['offensive', 'spam']);
    expect(JSON.stringify(item)).not.toContain(reporters[0]!.id);
  });

  it('keep removes it from the queue, keeps report_count, and a new report brings it back', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 3 });
    await report(id, reporters[0]!, new Date(Date.now() - 60_000));
    const res = await patchReview(id, { action: 'keep' });
    expect(res.status).toBe(200);
    expect(res.body as AdminReviewItem).toMatchObject({ reportCount: 1, newReportCount: 0 });
    expect((await queue()).map((r) => r.id)).not.toContain(id);

    await report(id, reporters[1]!, new Date(Date.now() + 1000));
    const back = (await queue()).find((r) => r.id === id);
    expect(back).toMatchObject({ reportCount: 2, newReportCount: 1 });
  });

  it('hide removes the review publicly and recalculates avg_rating and review_count', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Rating Cuts', city: CITY });
    await insertTestReview(s, author.id, { rating: 5 });
    const bad = await insertTestReview(s, author.id, { rating: 1 });
    await report(bad, reporters[0]!);

    const res = await patchReview(bad, { action: 'hide', reason: 'Abusive language' });
    expect(res.status).toBe(200);
    expect((res.body as AdminReviewItem).isHidden).toBe(true);
    expect(await shopRating(s.shop.id)).toEqual({ average: 5, count: 1 });
    expect(await publicReviewIds(s)).not.toContain(bad);
    expect((await queue()).map((r) => r.id)).not.toContain(bad);

    const [log] = await db
      .select()
      .from(adminLogs)
      .where(and(eq(adminLogs.targetType, 'review'), eq(adminLogs.targetId, bad)));
    expect(log).toMatchObject({ action: 'review.hide' });
    expect(log?.details).toMatchObject({ reason: 'Abusive language' });

    const hidden = await request(testApp())
      .get('/api/v1/admin/reviews?view=hidden&limit=50')
      .set('Cookie', admin.cookie);
    expect((hidden.body as AdminReviewList).data.map((r) => r.id)).toContain(bad);
  });

  it('unhide restores the rating', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Unhide Cuts', city: CITY });
    await insertTestReview(s, author.id, { rating: 4 });
    const id = await insertTestReview(s, author.id, { rating: 2 });
    await patchReview(id, { action: 'hide', reason: 'Mistake' });
    const res = await patchReview(id, { action: 'unhide' });
    expect(res.status).toBe(200);
    expect(await shopRating(s.shop.id)).toEqual({ average: 3, count: 2 });
    expect(await publicReviewIds(s)).toContain(id);
  });

  it('hide needs a reason (400)', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 2 });
    expect((await patchReview(id, { action: 'hide' })).status).toBe(400);
  });

  it('keep a hidden review and hide twice → 409 INVALID_REVIEW_STATE', async () => {
    const id = await insertTestReview(shop, author.id, { rating: 2 });
    expect((await patchReview(id, { action: 'hide', reason: 'Spam text' })).status).toBe(200);
    const keep = await patchReview(id, { action: 'keep' });
    expect(keep.status).toBe(409);
    expect(codeOf(keep)).toBe('INVALID_REVIEW_STATE');
    expect(detailsOf(keep)).toEqual({ current: 'hidden' });
    const again = await patchReview(id, { action: 'hide', reason: 'Spam text' });
    expect(codeOf(again)).toBe('INVALID_REVIEW_STATE');
  });

  it('photos: newest first, filter by shop, hide removes from public profile, unhide', async () => {
    const s = await createPublicShop(PREFIX, { name: 'Photo Cuts', city: CITY });
    const [older] = await db
      .insert(shopPhotos)
      .values({
        shopId: s.shop.id,
        url: 'https://example.com/a.jpg',
        createdAt: new Date(Date.now() - 60_000),
      })
      .returning({ id: shopPhotos.id });
    const [newer] = await db
      .insert(shopPhotos)
      .values({ shopId: s.shop.id, url: 'https://example.com/b.jpg' })
      .returning({ id: shopPhotos.id });

    const list = await request(testApp())
      .get(`/api/v1/admin/photos?shopId=${s.shop.id}`)
      .set('Cookie', admin.cookie);
    expect((list.body as AdminPhotoList).data.map((p) => p.id)).toEqual([newer!.id, older!.id]);

    const hide = await patchPhoto(newer!.id, { action: 'hide' });
    expect(hide.status).toBe(200);
    expect((hide.body as AdminPhotoItem).isHidden).toBe(true);
    const profile = await request(testApp()).get(`/api/v1/shops/${s.shop.slug}`);
    const photoIds = (profile.body as { photos: { id: string }[] }).photos.map((p) => p.id);
    expect(photoIds).toEqual([older!.id]);

    const twice = await patchPhoto(newer!.id, { action: 'hide' });
    expect(codeOf(twice)).toBe('INVALID_PHOTO_STATE');
    expect((await patchPhoto(newer!.id, { action: 'unhide' })).status).toBe(200);

    const logs = await db
      .select({ action: adminLogs.action })
      .from(adminLogs)
      .where(and(eq(adminLogs.targetType, 'photo'), eq(adminLogs.targetId, newer!.id)));
    expect(logs.map((l) => l.action).sort()).toEqual(['photo.hide', 'photo.unhide']);
  });

  it('unknown ids → 404', async () => {
    const r = await patchReview(randomUUID(), { action: 'keep' });
    expect(codeOf(r)).toBe('REVIEW_NOT_FOUND');
    const p = await patchPhoto(randomUUID(), { action: 'hide' });
    expect(codeOf(p)).toBe('PHOTO_NOT_FOUND');
  });
});
