/** Review rules shared by the API and the web app (Phase 7, ARCHITECTURE §8). */

/** A customer may edit a review for 7 days after `created_at` (FR-REV-02). */
export const REVIEW_EDIT_DAYS = 7;

/** Matches `reviews.comment varchar(1000)`. */
export const REVIEW_COMMENT_MAX = 1000;

/** Matches `reviews.barber_reply varchar(1000)`. */
export const REVIEW_REPLY_MAX = 1000;
export const REVIEW_REPLY_MIN = 2;

/** Label + ": " + details fits `review_reports.reason varchar(300)`. */
export const REVIEW_REPORT_DETAILS_MAX = 200;

/** Review create + edit per minute per customer. */
export const REVIEW_WRITE_RATE_LIMIT = 10;
/** Reports per minute per user. */
export const REVIEW_REPORT_RATE_LIMIT = 10;
/** Reply create + edit per minute per barber. */
export const REVIEW_REPLY_RATE_LIMIT = 30;

/** Default page size of `GET /reviews/me` and `GET /barber/reviews`. */
export const REVIEW_PAGE_LIMIT = 10;

export const REVIEW_REPORT_REASONS = ['spam', 'offensive', 'fake', 'other'] as const;
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number];

export const REVIEW_REPORT_REASON_LABELS: Record<ReviewReportReason, string> = {
  spam: 'Spam or advertising',
  offensive: 'Offensive language',
  fake: 'Fake or not a real visit',
  other: 'Other',
};

/** Words shown next to the stars, so the value never depends on colour. Index = rating. */
export const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;
