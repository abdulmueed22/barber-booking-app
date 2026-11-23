import type { Paginated } from '../schemas/pagination';

/** Response types of the review routes (Phase 7). Times are ISO UTC strings. */

export type ReviewShop = {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  timezone: string;
};

export type ReviewVisit = { startsAt: string; staffName: string; services: string[] };

/** A review as its author sees it (`/reviews/me`, create and edit responses). */
export type MyReview = {
  id: string;
  bookingId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
  /** `createdAt` + REVIEW_EDIT_DAYS. */
  editableUntil: string;
  /** now < editableUntil && !isHidden. */
  canEdit: boolean;
  /** Shown to the author as "Hidden by a moderator". */
  isHidden: boolean;
  barberReply: string | null;
  barberRepliedAt: string | null;
  shop: ReviewShop;
  visit: ReviewVisit;
};

/** The review of one booking, on `BookingSummary`. */
export type BookingReviewState = { id: string; rating: number; canEdit: boolean };

/** A review as the shop's barber sees it (`/barber/reviews`). */
export type BarberReview = {
  id: string;
  rating: number;
  comment: string | null;
  /** Full name: the barber already sees it on the booking (Phase 6). */
  customerName: string;
  createdAt: string;
  updatedAt: string;
  isHidden: boolean;
  barberReply: string | null;
  barberRepliedAt: string | null;
  /** !isHidden && barberReply === null. */
  canReply: boolean;
  /** !isHidden && barberReply !== null. */
  canEditReply: boolean;
  visit: ReviewVisit & { bookingId: string };
};

export type RatingDistribution = { 1: number; 2: number; 3: number; 4: number; 5: number };

export type BarberReviewsSummary = {
  /** `shops.avg_rating`. */
  average: number;
  /** `shops.review_count`. */
  count: number;
  /** Non-hidden reviews only. */
  distribution: RatingDistribution;
  /** Non-hidden reviews without a reply. */
  unreplied: number;
};

export type BarberReviewsResponse = Paginated<BarberReview> & { summary: BarberReviewsSummary };

export type ReportReviewResponse = { reported: true };
