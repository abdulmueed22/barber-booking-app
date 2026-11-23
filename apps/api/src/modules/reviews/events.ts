import { logger } from '../../lib/logger';

/** What review side effects receive. No comment text, so nothing personal ends up in logs by accident. */
export type ReviewEventPayload = { id: string; shopId: string; rating: number };

/**
 * Review side effects (in-app notifications, task 8.3). Phase 7 ships a no-op; Phase 8 passes the real one
 * through `AppDeps.reviewEvents`. Called only after the transaction commits. Edits and reports emit nothing.
 */
export type ReviewEvents = {
  created(review: ReviewEventPayload): Promise<void>;
  replied(review: ReviewEventPayload): Promise<void>;
};

export const noopReviewEvents: ReviewEvents = {
  created: () => Promise.resolve(),
  replied: () => Promise.resolve(),
};

/** Runs an event and swallows its error: a failed notification never fails the request. */
export async function emitReviewSafely(
  events: ReviewEvents,
  name: keyof ReviewEvents,
  review: ReviewEventPayload,
): Promise<void> {
  try {
    await events[name](review);
  } catch (error) {
    logger.error(
      {
        reviewId: review.id,
        shopId: review.shopId,
        event: name,
        err: error instanceof Error ? error.name : typeof error,
      },
      'review_event_failed',
    );
  }
}
