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
 * The admin moderation queue query that task 9.4 reuses: reported, still visible reviews, most reported
 * first, then newest.
 */
export async function listReportedReviews(
  db: DbOrTx,
  page: { page: number; limit: number },
): Promise<{ id: string; shopId: string; rating: number; reportCount: number }[]> {
  return db
    .select({
      id: reviews.id,
      shopId: reviews.shopId,
      rating: reviews.rating,
      reportCount: reviews.reportCount,
    })
    .from(reviews)
    .where(and(gt(reviews.reportCount, 0), eq(reviews.isHidden, false)))
    .orderBy(desc(reviews.reportCount), desc(reviews.createdAt), desc(reviews.id))
    .limit(page.limit)
    .offset((page.page - 1) * page.limit);
}
