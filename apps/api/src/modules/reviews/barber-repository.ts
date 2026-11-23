import type { BarberReviewsQuery, BarberReviewsSummary } from '@barber/shared';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { reviews } from '../../db/schema';

/** Barber-side review queries (spec 7.3). Every query is scoped to the caller's own shop. */

/** The list filter: own shop, plus the `reply` and `rating` filters combined with AND. */
export function barberReviewsWhere(shopId: string, query: BarberReviewsQuery) {
  return and(
    eq(reviews.shopId, shopId),
    query.reply === 'unreplied' ? isNull(reviews.barberReply) : undefined,
    query.reply === 'replied' ? isNotNull(reviews.barberReply) : undefined,
    query.rating !== undefined ? eq(reviews.rating, query.rating) : undefined,
  );
}

/**
 * Summary over the whole shop's non-hidden reviews, ignoring filters, in one query. Average and count come
 * from `shops`, which `recalcShopRating` keeps in step with the reviews.
 */
export async function barberReviewsSummary(
  db: DbOrTx,
  shopId: string,
): Promise<BarberReviewsSummary> {
  const result = await db.execute<{
    avg_rating: string;
    review_count: number;
    r1: number;
    r2: number;
    r3: number;
    r4: number;
    r5: number;
    unreplied: number;
  }>(sql`
    SELECT s.avg_rating, s.review_count,
      count(r.id) FILTER (WHERE r.rating = 1)::int AS r1,
      count(r.id) FILTER (WHERE r.rating = 2)::int AS r2,
      count(r.id) FILTER (WHERE r.rating = 3)::int AS r3,
      count(r.id) FILTER (WHERE r.rating = 4)::int AS r4,
      count(r.id) FILTER (WHERE r.rating = 5)::int AS r5,
      count(r.id) FILTER (WHERE r.barber_reply IS NULL)::int AS unreplied
    FROM shops s
    LEFT JOIN reviews r ON r.shop_id = s.id AND NOT r.is_hidden
    WHERE s.id = ${shopId}
    GROUP BY s.id`);
  const row = result.rows[0];
  return {
    average: Number(row?.avg_rating ?? 0),
    count: Number(row?.review_count ?? 0),
    distribution: {
      1: Number(row?.r1 ?? 0),
      2: Number(row?.r2 ?? 0),
      3: Number(row?.r3 ?? 0),
      4: Number(row?.r4 ?? 0),
      5: Number(row?.r5 ?? 0),
    },
    unreplied: Number(row?.unreplied ?? 0),
  };
}

/**
 * Sets the reply only while the review is visible and the reply state matches `expect` (`none` for a new
 * reply, `some` for an edit). One statement, so two tabs can never post two replies. Returns false when
 * no row matched.
 */
export async function setReplyGuarded(
  db: DbOrTx,
  args: { id: string; shopId: string; reply: string; at: Date; expect: 'none' | 'some' },
): Promise<boolean> {
  const rows = await db
    .update(reviews)
    .set({ barberReply: args.reply, barberRepliedAt: args.at, updatedAt: args.at })
    .where(
      and(
        eq(reviews.id, args.id),
        eq(reviews.shopId, args.shopId),
        eq(reviews.isHidden, false),
        args.expect === 'none' ? isNull(reviews.barberReply) : isNotNull(reviews.barberReply),
      ),
    )
    .returning({ id: reviews.id });
  return rows.length > 0;
}
