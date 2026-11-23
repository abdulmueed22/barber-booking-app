import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { reviews, shops } from '../db/schema';
import { insertTestBooking, pkt } from './bookings';
import type { PublicShopFixture } from './shops';

/** Review fixtures inserted straight into the database (Phase 7 tests). */

/** Each fixture booking gets its own hour, so the staff overlap constraint never fires between them. */
let nextSlot = 0;
const nextStart = () => new Date(pkt('2025-01-01', '00:00').getTime() + nextSlot++ * 3_600_000);

/** A completed past booking of `customerId` at the shop, without a review. */
export function completedBooking(
  shop: PublicShopFixture,
  customerId: string | null,
  start = nextStart(),
): Promise<string> {
  return insertTestBooking({
    shopId: shop.shop.id,
    staffId: shop.ownerStaffId,
    serviceId: shop.serviceIds[0]!,
    start,
    status: 'completed',
    customerId,
  });
}

/** A completed booking with a review, inserted directly (no rating recalculation). Returns the review id. */
export async function insertTestReview(
  shop: PublicShopFixture,
  customerId: string,
  values: Partial<typeof reviews.$inferInsert> & { rating: number },
): Promise<string> {
  const bookingId = await completedBooking(shop, customerId);
  const [row] = await db
    .insert(reviews)
    .values({ bookingId, customerId, shopId: shop.shop.id, ...values })
    .returning({ id: reviews.id });
  return row!.id;
}

export async function shopRating(shopId: string): Promise<{ average: number; count: number }> {
  const [row] = await db
    .select({ average: shops.avgRating, count: shops.reviewCount })
    .from(shops)
    .where(eq(shops.id, shopId));
  return { average: Number(row!.average), count: row!.count };
}
