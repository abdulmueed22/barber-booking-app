import type {
  BarberReview,
  BarberReviewsQuery,
  BarberReviewsResponse,
  ReplyBody,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { getOwnShop, notOwner } from '../shops/ownership';
import * as barberRepo from './barber-repository';
import { emitReviewSafely, noopReviewEvents, type ReviewEvents } from './events';
import * as repo from './repository';
import { reviewHidden, reviewNotFound } from './service';

const replyExists = () =>
  new AppError(409, 'REPLY_EXISTS', 'You have already replied to this review');
const noReply = () => new AppError(409, 'NO_REPLY', 'There is no reply to edit yet');

export function toBarberReview(row: repo.ReviewRow): BarberReview {
  return {
    id: row.id,
    rating: row.rating,
    comment: row.comment,
    customerName: row.customerName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    isHidden: row.isHidden,
    barberReply: row.barberReply,
    barberRepliedAt: row.barberRepliedAt?.toISOString() ?? null,
    canReply: !row.isHidden && row.barberReply === null,
    canEditReply: !row.isHidden && row.barberReply !== null,
    visit: {
      bookingId: row.bookingId,
      startsAt: row.visit.startsAt.toISOString(),
      staffName: row.visit.staffName,
      services: row.visit.services,
    },
  };
}

export function createBarberReviewService({
  db,
  events = noopReviewEvents,
  now = () => new Date(),
}: {
  db: Db;
  events?: ReviewEvents;
  now?: () => Date;
}) {
  /** The review, if it belongs to the barber's shop: unknown → 404, another shop's → 403 NOT_OWNER. */
  async function loadOwned(userId: string, id: string) {
    const shop = await getOwnShop(db, userId);
    const review = await repo.findReviewState(db, id);
    if (!review) throw reviewNotFound();
    if (review.shopId !== shop.id) throw notOwner();
    return { shop, review };
  }

  async function loadBarberReview(id: string): Promise<BarberReview> {
    const row = await repo.findReview(db, id);
    if (!row) throw reviewNotFound();
    return toBarberReview(row);
  }

  /** `GET /barber/reviews` (spec 7.3): every review of the own shop, hidden ones flagged. */
  async function list(userId: string, query: BarberReviewsQuery): Promise<BarberReviewsResponse> {
    const shop = await getOwnShop(db, userId);
    const [{ data, total }, summary] = await Promise.all([
      repo.listReviews(db, barberRepo.barberReviewsWhere(shop.id, query), query),
      barberRepo.barberReviewsSummary(db, shop.id),
    ]);
    return {
      data: data.map(toBarberReview),
      meta: { page: query.page, limit: query.limit, total },
      summary,
    };
  }

  /** `POST` (new reply) and `PATCH` (edit) share the guarded update; a miss is explained by a re-read. */
  async function writeReply(
    userId: string,
    id: string,
    body: ReplyBody,
    expect: 'none' | 'some',
  ): Promise<BarberReview> {
    const { shop, review } = await loadOwned(userId, id);
    if (review.isHidden) throw reviewHidden();
    const ok = await barberRepo.setReplyGuarded(db, {
      id,
      shopId: shop.id,
      reply: body.reply,
      at: now(),
      expect,
    });
    if (!ok) {
      const current = await repo.findReviewState(db, id);
      if (!current) throw reviewNotFound();
      if (current.isHidden) throw reviewHidden();
      throw expect === 'none' ? replyExists() : noReply();
    }
    logger.info(
      { reviewId: id, shopId: shop.id },
      expect === 'none' ? 'review_replied' : 'reply_edited',
    );
    if (expect === 'none') {
      await emitReviewSafely(events, 'replied', { id, shopId: shop.id, rating: review.rating });
    }
    return loadBarberReview(id);
  }

  return {
    list,
    reply: (userId: string, id: string, body: ReplyBody) => writeReply(userId, id, body, 'none'),
    editReply: (userId: string, id: string, body: ReplyBody) =>
      writeReply(userId, id, body, 'some'),
  };
}

export type BarberReviewService = ReturnType<typeof createBarberReviewService>;
