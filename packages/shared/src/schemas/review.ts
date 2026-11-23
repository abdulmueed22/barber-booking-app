import { z } from 'zod';
import {
  REVIEW_COMMENT_MAX,
  REVIEW_PAGE_LIMIT,
  REVIEW_REPLY_MAX,
  REVIEW_REPLY_MIN,
  REVIEW_REPORT_DETAILS_MAX,
  REVIEW_REPORT_REASONS,
} from '../reviews/constants';
import { uuidSchema } from './common';
import { MAX_PAGE_LIMIT } from './pagination';

/** Request schemas of the review routes (Phase 7). */

const ratingSchema = z.coerce
  .number()
  .int('Pick 1 to 5 stars')
  .min(1, 'Pick 1 to 5 stars')
  .max(5, 'Pick 1 to 5 stars');

/** Trimmed; an empty or spaces-only comment is stored as null. */
const commentSchema = z
  .string()
  .trim()
  .max(REVIEW_COMMENT_MAX, `Keep it under ${REVIEW_COMMENT_MAX} characters`)
  .transform((s) => (s === '' ? null : s));

export const createReviewSchema = z
  .object({ rating: ratingSchema, comment: commentSchema.optional() })
  .strict();
export type CreateReviewInput = z.input<typeof createReviewSchema>;
export type CreateReviewBody = z.output<typeof createReviewSchema>;

export const updateReviewSchema = z
  .object({ rating: ratingSchema.optional(), comment: commentSchema.nullable().optional() })
  .strict()
  .refine(
    (v) => v.rating !== undefined || v.comment !== undefined,
    'Change the rating or the comment',
  );
export type UpdateReviewInput = z.input<typeof updateReviewSchema>;
export type UpdateReviewBody = z.output<typeof updateReviewSchema>;

export const reviewIdParamsSchema = z.object({ id: uuidSchema }).strict();

export const myReviewsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(REVIEW_PAGE_LIMIT),
  })
  .strict();
export type MyReviewsQuery = z.output<typeof myReviewsQuerySchema>;

export const REVIEW_REPLY_FILTERS = ['all', 'unreplied', 'replied'] as const;
export type ReviewReplyFilter = (typeof REVIEW_REPLY_FILTERS)[number];

export const barberReviewsQuerySchema = z
  .object({
    reply: z.enum(REVIEW_REPLY_FILTERS).default('all'),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(REVIEW_PAGE_LIMIT),
  })
  .strict();
export type BarberReviewsQuery = z.output<typeof barberReviewsQuerySchema>;

export const replySchema = z
  .object({
    reply: z
      .string()
      .trim()
      .min(REVIEW_REPLY_MIN, `Write at least ${REVIEW_REPLY_MIN} characters`)
      .max(REVIEW_REPLY_MAX, `Keep it under ${REVIEW_REPLY_MAX} characters`),
  })
  .strict();
export type ReplyBody = z.output<typeof replySchema>;

export const reportReviewSchema = z
  .object({
    reason: z.enum(REVIEW_REPORT_REASONS),
    details: z
      .string()
      .trim()
      .max(REVIEW_REPORT_DETAILS_MAX, `Keep it under ${REVIEW_REPORT_DETAILS_MAX} characters`)
      .optional(),
  })
  .strict()
  .refine((v) => v.reason !== 'other' || (v.details?.length ?? 0) >= 3, {
    path: ['details'],
    message: 'Tell us what is wrong (at least 3 characters)',
  });
export type ReportReviewInput = z.input<typeof reportReviewSchema>;
export type ReportReviewBody = z.output<typeof reportReviewSchema>;
