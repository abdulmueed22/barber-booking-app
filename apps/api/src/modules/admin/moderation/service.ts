import type {
  AdminPhotoItem,
  AdminPhotoList,
  AdminPhotoListQuery,
  AdminReviewItem,
  AdminReviewList,
  AdminReviewListQuery,
  ModeratePhotoBody,
  ModerateReviewBody,
} from '@barber/shared';
import type { Db } from '../../../db/client';
import { AppError } from '../../../lib/errors';
import { recalcShopRating } from '../../reviews/rating';
import { lockShop } from '../../shops/ownership';
import { logAdminAction } from '../audit';
import * as repo from './repository';

const reviewNotFound = () => new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found');
const photoNotFound = () => new AppError(404, 'PHOTO_NOT_FOUND', 'Photo not found');

/** Review and photo moderation (task 9.4). */
export function createModerationService({ db }: { db: Db }) {
  async function listReviews(q: AdminReviewListQuery): Promise<AdminReviewList> {
    const { rows, total } = await repo.listAdminReviews(db, q.view, q);
    return { data: rows, meta: { page: q.page, limit: q.limit, total } };
  }

  /**
   * Hide and unhide change the rating, so they lock the shop row and recalculate in the same transaction
   * (ARCHITECTURE §8 review rules). Keep only stamps `moderated_at`.
   */
  async function moderateReview(
    adminId: string,
    id: string,
    body: ModerateReviewBody,
  ): Promise<AdminReviewItem> {
    const target = await repo.findReviewTarget(db, id);
    if (!target) throw reviewNotFound();
    const fromHidden = body.action === 'unhide';
    await db.transaction(async (tx) => {
      if (body.action !== 'keep') await lockShop(tx, target.shopId);
      const changed = await repo.moderateReview(tx, id, {
        fromHidden,
        ...(body.action === 'keep' ? {} : { isHidden: body.action === 'hide' }),
      });
      if (!changed) {
        // Read again: a parallel admin may have changed it since `target` was loaded.
        const current = (await repo.findReviewTarget(tx, id))?.isHidden ? 'hidden' : 'visible';
        throw new AppError(
          409,
          'INVALID_REVIEW_STATE',
          current === 'hidden' ? 'This review is hidden' : 'This review is visible',
          { current },
        );
      }
      if (body.action !== 'keep') await recalcShopRating(tx, target.shopId);
      await logAdminAction(tx, {
        adminId,
        action: `review.${body.action}`,
        targetType: 'review',
        targetId: id,
        label: `${target.shopName} · ${target.rating}★ by ${target.authorName}`,
        details: { shopId: target.shopId, ...(body.reason ? { reason: body.reason } : {}) },
      });
    });
    const item = await repo.findAdminReview(db, id);
    if (!item) throw reviewNotFound();
    return item;
  }

  async function listPhotos(q: AdminPhotoListQuery): Promise<AdminPhotoList> {
    const { rows, total } = await repo.listAdminPhotos(db, q);
    return { data: rows, meta: { page: q.page, limit: q.limit, total } };
  }

  async function moderatePhoto(
    adminId: string,
    id: string,
    body: ModeratePhotoBody,
  ): Promise<AdminPhotoItem> {
    const hide = body.action === 'hide';
    await db.transaction(async (tx) => {
      const changed = await repo.setPhotoHidden(tx, id, hide);
      if (!changed) {
        const current = await repo.findAdminPhoto(tx, id);
        if (!current) throw photoNotFound();
        throw new AppError(
          409,
          'INVALID_PHOTO_STATE',
          current.isHidden ? 'This photo is already hidden' : 'This photo is already visible',
          { current: current.isHidden ? 'hidden' : 'visible' },
        );
      }
      const photo = await repo.findAdminPhoto(tx, id);
      await logAdminAction(tx, {
        adminId,
        action: hide ? 'photo.hide' : 'photo.unhide',
        targetType: 'photo',
        targetId: id,
        label: `Photo of ${photo?.shop.name ?? 'a shop'}`,
        details: { shopId: changed.shopId, ...(body.reason ? { reason: body.reason } : {}) },
      });
    });
    const photo = await repo.findAdminPhoto(db, id);
    if (!photo) throw photoNotFound();
    return photo;
  }

  return { listReviews, moderateReview, listPhotos, moderatePhoto };
}

export type ModerationService = ReturnType<typeof createModerationService>;
