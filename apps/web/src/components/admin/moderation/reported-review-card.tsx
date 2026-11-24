'use client';

import { REASON_MAX, REVIEW_REPORT_REASON_LABELS, type AdminReviewItem } from '@barber/shared';
import { ChevronDown, Eye, EyeOff, Flag, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { ReviewStars } from '@/components/review/review-stars';
import { Button } from '@/components/ui/button';
import { adminDate } from '@/lib/admin-format';
import { useModerateReview } from '@/lib/queries/admin';
import { actionErrorMessage, ConfirmActionDialog } from '../confirm-action-dialog';

function reasonLabel(reason: string | null): string {
  if (!reason) return 'No reason given';
  return (REVIEW_REPORT_REASON_LABELS as Record<string, string>)[reason] ?? reason;
}

/** One review in the moderation list (task 9.4): full text, report reasons, and keep / hide / unhide. */
export function ReportedReviewCard({ review }: { review: AdminReviewItem }) {
  const moderate = useModerateReview();
  const [confirm, setConfirm] = useState<'hide' | 'unhide' | null>(null);
  const [showReports, setShowReports] = useState(false);

  const keep = () =>
    moderate.mutate(
      { id: review.id, action: 'keep' },
      {
        onSuccess: () => toast.success('Review kept. It left the queue.'),
        onError: (error) => toast.error(actionErrorMessage(error)),
      },
    );

  return (
    <article
      aria-label={`Review of ${review.shop.name} by ${review.author.name}`}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={`/shops/${review.shop.slug}`}
            className="w-fit cursor-pointer font-medium underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {review.shop.name}
          </Link>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ReviewStars rating={review.rating} />
            <span>
              {review.author.name} · {adminDate(review.createdAt)}
            </span>
          </p>
        </div>
        {review.reportCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning px-2.5 py-0.5 text-xs font-medium text-warning-foreground">
            <Flag aria-hidden="true" className="size-3.5" />
            {review.reportCount} {review.reportCount === 1 ? 'report' : 'reports'}
            {review.newReportCount > 0 && review.newReportCount !== review.reportCount
              ? ` (${review.newReportCount} new)`
              : ''}
          </span>
        ) : null}
      </header>

      {review.comment ? (
        <p className="break-words whitespace-pre-line">{review.comment}</p>
      ) : (
        <p className="text-sm text-muted-foreground">No comment, rating only.</p>
      )}
      {review.barberReply ? (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p className="font-medium">Reply from the shop</p>
          <p className="break-words whitespace-pre-line">{review.barberReply}</p>
        </div>
      ) : null}

      {review.reports.length > 0 ? (
        <div className="text-sm">
          <button
            type="button"
            aria-expanded={showReports}
            onClick={() => setShowReports((v) => !v)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-md font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <ChevronDown
              aria-hidden="true"
              className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${showReports ? 'rotate-180' : ''}`}
            />
            Report reasons
          </button>
          {showReports ? (
            <ul className="mt-1 flex flex-col gap-1 pl-5">
              {review.reports.map((r, i) => (
                <li key={`${r.createdAt}-${i}`} className="list-disc">
                  {reasonLabel(r.reason)}{' '}
                  <span className="text-muted-foreground">· {adminDate(r.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <footer className="flex flex-wrap gap-2">
        {review.isHidden ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 cursor-pointer"
            onClick={() => setConfirm('unhide')}
          >
            <Eye aria-hidden="true" />
            Unhide
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="secondary"
              className="h-11 cursor-pointer"
              disabled={moderate.isPending}
              onClick={keep}
            >
              <ShieldCheck aria-hidden="true" />
              Keep
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11 cursor-pointer"
              onClick={() => setConfirm('hide')}
            >
              <EyeOff aria-hidden="true" />
              Hide
            </Button>
          </>
        )}
      </footer>

      {confirm ? (
        <ConfirmActionDialog
          open
          onOpenChange={(next) => !next && setConfirm(null)}
          title={confirm === 'hide' ? 'Hide this review?' : 'Unhide this review?'}
          description={
            confirm === 'hide'
              ? 'The review is removed from the shop page and the rating is recalculated.'
              : 'The review shows on the shop page again and counts toward the rating.'
          }
          confirmLabel={confirm === 'hide' ? 'Hide review' : 'Unhide review'}
          destructive={confirm === 'hide'}
          successMessage={confirm === 'hide' ? 'Review hidden' : 'Review visible again'}
          {...(confirm === 'hide'
            ? {
                reason: {
                  label: 'Reason',
                  hint: 'Kept in the activity log.',
                  min: 3,
                  max: REASON_MAX,
                },
              }
            : {})}
          onConfirm={(reason) => moderate.mutateAsync({ id: review.id, action: confirm, reason })}
        />
      ) : null}
    </article>
  );
}
