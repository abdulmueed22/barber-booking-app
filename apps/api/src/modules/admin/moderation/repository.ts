import type { AdminPhotoItem, AdminPhotoListQuery, AdminReviewItem } from '@barber/shared';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { DbOrTx, DbTx } from '../../../db/client';
import { reviewReports, reviews, shopPhotos, shops, users } from '../../../db/schema';
import {
  newReportCount,
  reportedQueueOrder,
  reportedQueueWhere,
} from '../../reviews/report-repository';

const REPORTS_SHOWN = 5;

const reviewColumns = {
  id: reviews.id,
  rating: reviews.rating,
  comment: reviews.comment,
  barberReply: reviews.barberReply,
  isHidden: reviews.isHidden,
  reportCount: reviews.reportCount,
  newReportCount,
  moderatedAt: reviews.moderatedAt,
  createdAt: reviews.createdAt,
  shopId: shops.id,
  shopName: shops.name,
  shopSlug: shops.slug,
  authorId: users.id,
  authorName: users.name,
};

/** The newest reasons per review, without reporter identities (Phase 7 rule). */
async function reportsFor(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return new Map<string, AdminReviewItem['reports']>();
  const rows = await db
    .select({
      reviewId: reviewReports.reviewId,
      reason: reviewReports.reason,
      createdAt: reviewReports.createdAt,
    })
    .from(reviewReports)
    .where(inArray(reviewReports.reviewId, ids))
    .orderBy(desc(reviewReports.createdAt));
  const map = new Map<string, AdminReviewItem['reports']>();
  for (const r of rows) {
    const list = map.get(r.reviewId) ?? [];
    if (list.length < REPORTS_SHOWN) {
      list.push({ reason: r.reason, createdAt: r.createdAt.toISOString() });
    }
    map.set(r.reviewId, list);
  }
  return map;
}

function baseReviewQuery(db: DbOrTx) {
  return db
    .select(reviewColumns)
    .from(reviews)
    .innerJoin(shops, eq(shops.id, reviews.shopId))
    .innerJoin(users, eq(users.id, reviews.customerId));
}

type ReviewRow = Awaited<ReturnType<ReturnType<typeof baseReviewQuery>['execute']>>[number];

async function toItems(db: DbOrTx, rows: ReviewRow[]): Promise<AdminReviewItem[]> {
  const reports = await reportsFor(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    barberReply: r.barberReply,
    isHidden: r.isHidden,
    reportCount: r.reportCount,
    newReportCount: Number(r.newReportCount),
    moderatedAt: r.moderatedAt ? r.moderatedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    shop: { id: r.shopId, name: r.shopName, slug: r.shopSlug },
    author: { id: r.authorId, name: r.authorName },
    reports: reports.get(r.id) ?? [],
  }));
}

/** `reported`: the moderation queue. `hidden`: hidden reviews, most recently moderated first. */
export async function listAdminReviews(
  db: DbOrTx,
  view: 'reported' | 'hidden',
  page: { page: number; limit: number },
): Promise<{ rows: AdminReviewItem[]; total: number }> {
  const where = view === 'reported' ? reportedQueueWhere : eq(reviews.isHidden, true);
  const order =
    view === 'reported'
      ? reportedQueueOrder
      : [desc(sql`COALESCE(${reviews.moderatedAt}, ${reviews.updatedAt})`), desc(reviews.id)];
  const [rows, [count]] = await Promise.all([
    baseReviewQuery(db)
      .where(where)
      .orderBy(...order)
      .limit(page.limit)
      .offset((page.page - 1) * page.limit),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(where),
  ]);
  return { rows: await toItems(db, rows), total: Number(count?.n ?? 0) };
}

export async function findAdminReview(
  db: DbOrTx,
  id: string,
): Promise<AdminReviewItem | undefined> {
  const rows = await baseReviewQuery(db).where(eq(reviews.id, id)).limit(1);
  return (await toItems(db, rows))[0];
}

export async function findReviewTarget(db: DbOrTx, id: string) {
  const [row] = await db
    .select({
      shopId: reviews.shopId,
      isHidden: reviews.isHidden,
      rating: reviews.rating,
      shopName: shops.name,
      authorName: users.name,
    })
    .from(reviews)
    .innerJoin(shops, eq(shops.id, reviews.shopId))
    .innerJoin(users, eq(users.id, reviews.customerId))
    .where(eq(reviews.id, id))
    .limit(1);
  return row;
}

/** Guarded moderation write. `isHidden` undefined = keep (visible stays visible). Returns false on zero rows. */
export async function moderateReview(
  tx: DbTx,
  id: string,
  change: { fromHidden: boolean; isHidden?: boolean },
): Promise<boolean> {
  const rows = await tx
    .update(reviews)
    .set({
      ...(change.isHidden === undefined ? {} : { isHidden: change.isHidden }),
      moderatedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(and(eq(reviews.id, id), eq(reviews.isHidden, change.fromHidden)))
    .returning({ id: reviews.id });
  return rows.length > 0;
}

// ---- photos ----

const photoColumns = {
  id: shopPhotos.id,
  url: shopPhotos.url,
  isHidden: shopPhotos.isHidden,
  createdAt: shopPhotos.createdAt,
  shopId: shops.id,
  shopName: shops.name,
  shopSlug: shops.slug,
  shopStatus: shops.status,
};

type PhotoRow = {
  id: string;
  url: string;
  isHidden: boolean;
  createdAt: Date;
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopStatus: AdminPhotoItem['shop']['status'];
};

const toPhoto = (r: PhotoRow): AdminPhotoItem => ({
  id: r.id,
  url: r.url,
  isHidden: r.isHidden,
  createdAt: r.createdAt.toISOString(),
  shop: { id: r.shopId, name: r.shopName, slug: r.shopSlug, status: r.shopStatus },
});

/** Every gallery upload, newest first (task 9.4: there is no photo report flow in v1). */
export async function listAdminPhotos(
  db: DbOrTx,
  q: AdminPhotoListQuery,
): Promise<{ rows: AdminPhotoItem[]; total: number }> {
  const where = and(
    eq(shopPhotos.isHidden, q.view === 'hidden'),
    q.shopId ? eq(shopPhotos.shopId, q.shopId) : undefined,
  );
  const [rows, [count]] = await Promise.all([
    db
      .select(photoColumns)
      .from(shopPhotos)
      .innerJoin(shops, eq(shops.id, shopPhotos.shopId))
      .where(where)
      .orderBy(desc(shopPhotos.createdAt), desc(shopPhotos.id))
      .limit(q.limit)
      .offset((q.page - 1) * q.limit),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(shopPhotos)
      .where(where),
  ]);
  return { rows: rows.map(toPhoto), total: Number(count?.n ?? 0) };
}

export async function findAdminPhoto(db: DbOrTx, id: string): Promise<AdminPhotoItem | undefined> {
  const [row] = await db
    .select(photoColumns)
    .from(shopPhotos)
    .innerJoin(shops, eq(shops.id, shopPhotos.shopId))
    .where(eq(shopPhotos.id, id))
    .limit(1);
  return row ? toPhoto(row) : undefined;
}

/** Guarded hide/unhide. Returns the shop name, or undefined when zero rows changed. */
export async function setPhotoHidden(
  tx: DbTx,
  id: string,
  isHidden: boolean,
): Promise<{ shopId: string } | undefined> {
  const [row] = await tx
    .update(shopPhotos)
    .set({ isHidden, updatedAt: sql`now()` })
    .where(and(eq(shopPhotos.id, id), eq(shopPhotos.isHidden, !isHidden)))
    .returning({ shopId: shopPhotos.shopId });
  return row;
}
