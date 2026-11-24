import { and, desc, eq, gt, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { reviewReports, reviews, shops, users } from '../../db/schema';

/** Review report queries (spec 7.4). Reporter identities never leave these functions. */

export type ReportTarget = {
  id: string;
  customerId: string;
  isHidden: boolean;
  shopId: string;
  shopOwnerId: string;
  /** Phase 4 visibility: shop approved and its owner active. */
  shopIsPublic: boolean;
};

export async function findReportTarget(db: DbOrTx, id: string): Promise<ReportTarget | undefined> {
  const [row] = await db
    .select({
      id: reviews.id,
      customerId: reviews.customerId,
      isHidden: reviews.isHidden,
      shopId: shops.id,
      shopOwnerId: shops.ownerId,
      shopIsPublic: sql<boolean>`(${shops.status} = 'approved' AND ${users.isActive})`,
    })
    .from(reviews)
    .innerJoin(shops, eq(shops.id, reviews.shopId))
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(eq(reviews.id, id))
    .limit(1);
  return row;
}

/** Inserts the report and bumps `report_count`. A second report by the same user fails on the primary key. */
export async function insertReport(
  db: DbOrTx,
  r: { reviewId: string; userId: string; reason: string },
): Promise<void> {
  await db.insert(reviewReports).values(r);
  await db
    .update(reviews)
    .set({ reportCount: sql`${reviews.reportCount} + 1` })
    .where(eq(reviews.id, r.reviewId));
}

/**
 * Reports newer than the review's last moderation (task 9.4). "Keep" sets `moderated_at`, which clears the review
 * from the queue without touching `report_count`; a new report brings it back.
 */
export const newReportCount = sql<number>`(
  SELECT count(*)::int FROM ${reviewReports} rr
  WHERE rr.review_id = ${reviews.id}
    AND rr.created_at > COALESCE(${reviews.moderatedAt}, '-infinity'::timestamptz)
)`;

/** The admin moderation queue: visible reviews with at least one report since their last moderation. */
export const reportedQueueWhere = and(
  eq(reviews.isHidden, false),
  gt(reviews.reportCount, 0),
  sql`${newReportCount} > 0`,
);

/** Newest report first among reviews with the most new reports (used by task 9.4). */
export const reportedQueueOrder = [
  desc(newReportCount),
  desc(
    sql`(SELECT max(rr.created_at) FROM ${reviewReports} rr WHERE rr.review_id = ${reviews.id})`,
  ),
  desc(reviews.id),
];

/** The moderation queue, minimal fields (Phase 7 test; the admin page uses `modules/admin/moderation`). */
export async function listReportedReviews(
  db: DbOrTx,
  page: { page: number; limit: number },
): Promise<
  { id: string; shopId: string; rating: number; reportCount: number; newReportCount: number }[]
> {
  const rows = await db
    .select({
      id: reviews.id,
      shopId: reviews.shopId,
      rating: reviews.rating,
      reportCount: reviews.reportCount,
      newReportCount,
    })
    .from(reviews)
    .where(reportedQueueWhere)
    .orderBy(...reportedQueueOrder)
    .limit(page.limit)
    .offset((page.page - 1) * page.limit);
  return rows.map((r) => ({ ...r, newReportCount: Number(r.newReportCount) }));
}
