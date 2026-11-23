import type {
  CreateReviewBody,
  MyReview,
  MyReviewsQuery,
  Paginated,
  UpdateReviewBody,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { isUniqueViolation } from '../../lib/pgErrors';
import { lockShop } from '../shops/ownership';
import { emitReviewSafely, noopReviewEvents, type ReviewEvents } from './events';
import { recalcShopRating } from './rating';
import * as repo from './repository';
import { canEditReview, editableUntil } from './rules';

export const reviewNotFound = () => notFound('Review not found');
const bookingNotFound = () => notFound('Booking not found');
const notYourBooking = () =>
  new AppError(403, 'NOT_OWNER', 'This booking belongs to another customer');
const notYourReview = () =>
  new AppError(403, 'NOT_OWNER', 'This review belongs to another customer');
export const reviewHidden = () =>
  new AppError(409, 'REVIEW_HIDDEN', 'A moderator has hidden this review');
const reviewExists = () =>
  new AppError(409, 'REVIEW_EXISTS', 'You have already reviewed this visit');

export function toMyReview(row: repo.ReviewRow, now: Date): MyReview {
  return {
    id: row.id,
    bookingId: row.bookingId,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    editableUntil: editableUntil(row.createdAt).toISOString(),
    canEdit: canEditReview(row, now),
    isHidden: row.isHidden,
    barberReply: row.barberReply,
    barberRepliedAt: row.barberRepliedAt?.toISOString() ?? null,
    shop: row.shop,
    visit: {
      startsAt: row.visit.startsAt.toISOString(),
      staffName: row.visit.staffName,
      services: row.visit.services,
    },
  };
}

export function createReviewService({
  db,
  events = noopReviewEvents,
  now = () => new Date(),
}: {
  db: Db;
  events?: ReviewEvents;
  now?: () => Date;
}) {
  async function loadMine(id: string, at: Date): Promise<MyReview> {
    const row = await repo.findReview(db, id);
    if (!row) throw reviewNotFound();
    return toMyReview(row, at);
  }

  /** `POST /bookings/:id/review` (spec 7.1). */
  async function create(
    customerId: string,
    bookingId: string,
    body: CreateReviewBody,
  ): Promise<MyReview> {
    const booking = await repo.findBookingForReview(db, bookingId);
    if (!booking) throw bookingNotFound();
    // Ownership in the service (ARCHITECTURE §6). A walk-in has no customer, so it never matches.
    if (booking.customerId !== customerId) throw notYourBooking();
    if (booking.status !== 'completed') {
      throw new AppError(403, 'REVIEW_NOT_ALLOWED', 'You can review a visit once it is completed', {
        status: booking.status,
      });
    }

    let id: string;
    try {
      id = await db.transaction(async (tx) => {
        // Reviews of one shop run in turn, so each rating recalculation sees the reviews before it.
        await lockShop(tx, booking.shopId);
        if (await repo.hasReviewForBooking(tx, booking.id)) throw reviewExists();
        const reviewId = await repo.insertReview(tx, {
          bookingId: booking.id,
          customerId,
          shopId: booking.shopId,
          rating: body.rating,
          comment: body.comment ?? null,
        });
        await recalcShopRating(tx, booking.shopId);
        return reviewId;
      });
    } catch (error) {
      if (isUniqueViolation(error, 'one_review_per_booking')) throw reviewExists();
      throw error;
    }

    logger.info({ reviewId: id, shopId: booking.shopId, rating: body.rating }, 'review_created');
    const review = await loadMine(id, now());
    await emitReviewSafely(events, 'created', { id, shopId: booking.shopId, rating: body.rating });
    return review;
  }

  /** `GET /reviews/me` (spec 7.2): own reviews, hidden ones included, newest first. */
  async function listMine(customerId: string, query: MyReviewsQuery): Promise<Paginated<MyReview>> {
    const at = now();
    const { data, total } = await repo.listReviews(db, repo.byCustomer(customerId), query);
    return {
      data: data.map((row) => toMyReview(row, at)),
      meta: { page: query.page, limit: query.limit, total },
    };
  }

  /** `PATCH /reviews/:id` (spec 7.2). Checks in order: ownership, hidden, edit window. */
  async function update(customerId: string, id: string, body: UpdateReviewBody): Promise<MyReview> {
    const at = now();
    await db.transaction(async (tx) => {
      const found = await repo.findReviewState(tx, id);
      if (!found) throw reviewNotFound();
      if (found.customerId !== customerId) throw notYourReview();
      await lockShop(tx, found.shopId);
      // Re-read under the shop lock, so a parallel hide or edit is seen.
      const current = (await repo.findReviewState(tx, id))!;
      if (current.isHidden) throw reviewHidden();
      if (!canEditReview(current, at)) {
        throw new AppError(409, 'REVIEW_EDIT_CLOSED', 'Reviews can be edited for 7 days', {
          editableUntil: editableUntil(current.createdAt).toISOString(),
        });
      }
      const ratingChanged = body.rating !== undefined && body.rating !== current.rating;
      await repo.updateReview(tx, id, {
        ...(body.rating !== undefined ? { rating: body.rating } : {}),
        ...(body.comment !== undefined ? { comment: body.comment } : {}),
        updatedAt: at,
      });
      if (ratingChanged) await recalcShopRating(tx, current.shopId);
    });
    logger.info({ reviewId: id }, 'review_updated');
    return loadMine(id, at);
  }

  return { create, listMine, update };
}

export type ReviewService = ReturnType<typeof createReviewService>;
