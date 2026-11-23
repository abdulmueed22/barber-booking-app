import type { BookingStatus } from '@barber/shared';
import { count, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { bookings, reviews, shops, staff, users } from '../../db/schema';

/** Drizzle queries of the reviews module (Phase 7). Explicit columns; `customer_id` never reaches a client. */

export type BookingForReview = {
  id: string;
  customerId: string | null;
  shopId: string;
  status: BookingStatus;
};

export async function findBookingForReview(
  db: DbOrTx,
  bookingId: string,
): Promise<BookingForReview | undefined> {
  const [row] = await db
    .select({
      id: bookings.id,
      customerId: bookings.customerId,
      shopId: bookings.shopId,
      status: bookings.status,
    })
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .limit(1);
  return row;
}

export async function hasReviewForBooking(db: DbOrTx, bookingId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(eq(reviews.bookingId, bookingId))
    .limit(1);
  return row !== undefined;
}

export async function insertReview(
  db: DbOrTx,
  r: {
    bookingId: string;
    customerId: string;
    shopId: string;
    rating: number;
    comment: string | null;
  },
): Promise<string> {
  const [row] = await db.insert(reviews).values(r).returning({ id: reviews.id });
  return row!.id;
}

/** The columns the edit and reply rules need, without joins. */
export type ReviewState = {
  id: string;
  customerId: string;
  shopId: string;
  rating: number;
  isHidden: boolean;
  barberReply: string | null;
  createdAt: Date;
};

export async function findReviewState(db: DbOrTx, id: string): Promise<ReviewState | undefined> {
  const [row] = await db
    .select({
      id: reviews.id,
      customerId: reviews.customerId,
      shopId: reviews.shopId,
      rating: reviews.rating,
      isHidden: reviews.isHidden,
      barberReply: reviews.barberReply,
      createdAt: reviews.createdAt,
    })
    .from(reviews)
    .where(eq(reviews.id, id))
    .limit(1);
  return row;
}

export async function updateReview(
  db: DbOrTx,
  id: string,
  change: { rating?: number; comment?: string | null; updatedAt: Date },
): Promise<void> {
  await db.update(reviews).set(change).where(eq(reviews.id, id));
}

/** Service names of the review's booking, in booking order. */
const serviceNames = sql<string[] | null>`(
  SELECT json_agg(bs.service_name ORDER BY bs.created_at, bs.service_name)
  FROM booking_services bs WHERE bs.booking_id = ${reviews.bookingId})`;

const reviewColumns = {
  id: reviews.id,
  bookingId: reviews.bookingId,
  customerId: reviews.customerId,
  shopId: reviews.shopId,
  rating: reviews.rating,
  comment: reviews.comment,
  barberReply: reviews.barberReply,
  barberRepliedAt: reviews.barberRepliedAt,
  isHidden: reviews.isHidden,
  createdAt: reviews.createdAt,
  updatedAt: reviews.updatedAt,
  shopSlug: shops.slug,
  shopName: shops.name,
  shopLogoUrl: shops.logoUrl,
  shopTimezone: shops.timezone,
  customerName: users.name,
  visitStartsAt: bookings.startsAt,
  staffName: staff.name,
  services: serviceNames,
};

/** One review joined to its booking, staff, shop and author. Internal: services map it to a response type. */
export type ReviewRow = {
  id: string;
  bookingId: string;
  customerId: string;
  shopId: string;
  rating: number;
  comment: string | null;
  barberReply: string | null;
  barberRepliedAt: Date | null;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
  shop: { id: string; slug: string; name: string; logoUrl: string | null; timezone: string };
  customerName: string;
  visit: { startsAt: Date; staffName: string; services: string[] };
};

function selectReviews(db: DbOrTx) {
  return db
    .select(reviewColumns)
    .from(reviews)
    .innerJoin(bookings, eq(bookings.id, reviews.bookingId))
    .innerJoin(staff, eq(staff.id, bookings.staffId))
    .innerJoin(shops, eq(shops.id, reviews.shopId))
    .innerJoin(users, eq(users.id, reviews.customerId));
}

type RawRow = Awaited<ReturnType<typeof selectReviews>>[number];

function toRow(r: RawRow): ReviewRow {
  return {
    id: r.id,
    bookingId: r.bookingId,
    customerId: r.customerId,
    shopId: r.shopId,
    rating: r.rating,
    comment: r.comment,
    barberReply: r.barberReply,
    barberRepliedAt: r.barberRepliedAt,
    isHidden: r.isHidden,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    shop: {
      id: r.shopId,
      slug: r.shopSlug,
      name: r.shopName,
      logoUrl: r.shopLogoUrl,
      timezone: r.shopTimezone,
    },
    customerName: r.customerName,
    visit: { startsAt: r.visitStartsAt, staffName: r.staffName, services: r.services ?? [] },
  };
}

export async function findReview(db: DbOrTx, id: string): Promise<ReviewRow | undefined> {
  const [row] = await selectReviews(db).where(eq(reviews.id, id)).limit(1);
  return row ? toRow(row) : undefined;
}

/** A page of reviews matching `where`, newest first (uses `reviews_shop_created_idx` for shop lists). */
export async function listReviews(
  db: DbOrTx,
  where: SQL | undefined,
  page: { page: number; limit: number },
): Promise<{ data: ReviewRow[]; total: number }> {
  const [rows, [totalRow]] = await Promise.all([
    selectReviews(db)
      .where(where)
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(page.limit)
      .offset((page.page - 1) * page.limit),
    db.select({ n: count() }).from(reviews).where(where),
  ]);
  return { data: rows.map(toRow), total: Number(totalRow?.n ?? 0) };
}

export const byCustomer = (customerId: string) => eq(reviews.customerId, customerId);
export const byShop = (shopId: string) => eq(reviews.shopId, shopId);
