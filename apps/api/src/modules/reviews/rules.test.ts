import { BOOKING_STATUSES } from '@barber/shared';
import { describe, expect, it } from 'vitest';
import { canEditReview, canReviewBooking, editableUntil } from './rules';

const CREATED = new Date('2030-01-01T10:00:00.000Z');
const SEVEN_DAYS_LATER = new Date('2030-01-08T10:00:00.000Z');

describe('review rules', () => {
  it('editable until exactly 7 days after creation', () => {
    expect(editableUntil(CREATED)).toEqual(SEVEN_DAYS_LATER);
    expect(canEditReview({ createdAt: CREATED, isHidden: false }, CREATED)).toBe(true);
    expect(canEditReview({ createdAt: CREATED, isHidden: false }, SEVEN_DAYS_LATER)).toBe(true);
  });

  it('not editable at 7 days plus 1 ms', () => {
    const late = new Date(SEVEN_DAYS_LATER.getTime() + 1);
    expect(canEditReview({ createdAt: CREATED, isHidden: false }, late)).toBe(false);
  });

  it('hidden review is never editable', () => {
    expect(canEditReview({ createdAt: CREATED, isHidden: true }, CREATED)).toBe(false);
  });

  it('only completed bookings without a review can be reviewed', () => {
    for (const status of BOOKING_STATUSES) {
      for (const hasReview of [false, true]) {
        expect({ status, hasReview, can: canReviewBooking({ status, hasReview }) }).toEqual({
          status,
          hasReview,
          can: status === 'completed' && !hasReview,
        });
      }
    }
  });
});
