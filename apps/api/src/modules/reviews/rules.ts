import { REVIEW_EDIT_DAYS, type BookingStatus } from '@barber/shared';

/** Pure review rules (spec 7.1). No database access, so they are unit-tested directly. */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The last instant a customer may still edit: `createdAt` + 7 days. */
export function editableUntil(createdAt: Date): Date {
  return new Date(createdAt.getTime() + REVIEW_EDIT_DAYS * DAY_MS);
}

/** Editable up to and including `editableUntil`, and never once an admin hid it. */
export function canEditReview(r: { createdAt: Date; isHidden: boolean }, now: Date): boolean {
  return !r.isHidden && now.getTime() <= editableUntil(r.createdAt).getTime();
}

/** Only a completed booking without a review can be reviewed (ARCHITECTURE §8). */
export function canReviewBooking(b: { status: BookingStatus; hasReview: boolean }): boolean {
  return b.status === 'completed' && !b.hasReview;
}
