import {
  REVIEW_REPORT_REASON_LABELS,
  type ReportReviewBody,
  type ReportReviewResponse,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { isUniqueViolation } from '../../lib/pgErrors';
import * as reportRepo from './report-repository';
import { reviewNotFound } from './service';

const alreadyReported = () =>
  new AppError(409, 'ALREADY_REPORTED', 'You have already reported this review');

/** The stored reason: the label, or "Label: details" (at most 300 characters by construction). */
export function reportReason(body: ReportReviewBody): string {
  const label = REVIEW_REPORT_REASON_LABELS[body.reason];
  return body.details ? `${label}: ${body.details}` : label;
}

export function createReportService({ db }: { db: Db }) {
  /** `POST /reviews/:id/report` (spec 7.4). Any logged-in role; never one's own review. */
  async function report(
    userId: string,
    reviewId: string,
    body: ReportReviewBody,
  ): Promise<ReportReviewResponse> {
    const target = await reportRepo.findReportTarget(db, reviewId);
    // A hidden review, or one of a shop that is not public, answers like an unknown id. The shop's own
    // barber sees its reviews on /barber/reviews whatever the shop status, so they may report them.
    const ownShop = target?.shopOwnerId === userId;
    if (!target || target.isHidden || (!ownShop && !target.shopIsPublic)) throw reviewNotFound();
    if (target.customerId === userId) {
      throw new AppError(403, 'FORBIDDEN', "You can't report your own review");
    }
    try {
      await db.transaction((tx) =>
        reportRepo.insertReport(tx, { reviewId, userId, reason: reportReason(body) }),
      );
    } catch (error) {
      if (isUniqueViolation(error, 'review_reports_pkey')) throw alreadyReported();
      throw error;
    }
    logger.info({ reviewId, reason: body.reason }, 'review_reported');
    return { reported: true };
  }

  return { report };
}

export type ReportService = ReturnType<typeof createReportService>;
