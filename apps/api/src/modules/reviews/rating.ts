import { sql } from 'drizzle-orm';
import type { DbTx } from '../../db/client';

/**
 * Recomputes `shops.avg_rating` and `shops.review_count` from the shop's non-hidden reviews (spec 7 shared
 * contracts). Used by review create, edit (rating changed) and the Phase 9 hide. The caller holds the shop row
 * lock (`lockShop`), so two writes for one shop run in turn and the second always sees the first.
 * Same formula as the seed, so seed data and live data agree.
 */
export async function recalcShopRating(
  tx: DbTx,
  shopId: string,
): Promise<{ average: number; count: number }> {
  const result = await tx.execute<{ avg_rating: string; review_count: number }>(sql`
    UPDATE shops s SET
      avg_rating = COALESCE(
        (SELECT round(avg(r.rating)::numeric, 2) FROM reviews r WHERE r.shop_id = s.id AND NOT r.is_hidden), 0),
      review_count = (SELECT count(*)::int FROM reviews r WHERE r.shop_id = s.id AND NOT r.is_hidden),
      updated_at = now()
    WHERE s.id = ${shopId}
    RETURNING s.avg_rating, s.review_count`);
  const row = result.rows[0];
  return { average: Number(row?.avg_rating ?? 0), count: Number(row?.review_count ?? 0) };
}
