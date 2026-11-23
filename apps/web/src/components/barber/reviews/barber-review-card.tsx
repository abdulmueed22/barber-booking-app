'use client';

import type { BarberReview } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import {
  Check,
  EllipsisVertical,
  EyeOff,
  Flag,
  MessageSquareQuote,
  Pencil,
  Reply,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ReportReviewDialog } from '@/components/review/report-review-dialog';
import { ReviewStars } from '@/components/review/review-stars';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ApiError } from '@/lib/api';
import { apiErrorMessage } from '@/lib/form-errors';
import { useReplyToReview } from '@/lib/queries/barber-reviews';
import { ReplyForm } from './reply-form';

type Props = { review: BarberReview; timezone: string };

/** One review on /barber/reviews (spec 7.3): stars, comment, visit, and the shop's single public reply. */
export function BarberReviewCard({ review, timezone }: Props) {
  const [mode, setMode] = useState<'create' | 'edit' | null>(null);
  const reply = useReplyToReview();
  const [reportOpen, setReportOpen] = useState(false);
  const [reported, setReported] = useState(false);

  const submit = (text: string) => {
    if (!mode) return;
    const sent = mode;
    // The reply shows on the card at once (optimistic update), so the form closes now; an error puts the
    // card back and says why.
    setMode(null);
    reply.mutate(
      { review, reply: text, mode: sent },
      {
        onSuccess: () => {
          toast.success(sent === 'create' ? 'Reply posted' : 'Reply updated');
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'REPLY_EXISTS') {
            toast.info('This review already has a reply. Showing it now.');
            return;
          }
          toast.error(apiErrorMessage(error, 'We could not save your reply. Please try again.'));
        },
      },
    );
  };

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-semibold">{review.customerName}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <ReviewStars rating={review.rating} />
            <time dateTime={review.createdAt} className="tabular-nums">
              {formatInTimeZone(review.createdAt, timezone, 'dd MMM yyyy')}
            </time>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {review.isHidden && (
            <Badge variant="secondary" className="gap-1 bg-muted text-muted-foreground">
              <EyeOff aria-hidden="true" className="size-3.5" />
              Hidden by a moderator
            </Badge>
          )}
          {reported ? (
            <span className="inline-flex h-11 items-center gap-1 px-2 text-sm text-muted-foreground">
              <Check aria-hidden="true" className="size-4" />
              Reported
            </span>
          ) : (
            !review.isHidden && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11 cursor-pointer"
                    aria-label={`More actions for review by ${review.customerName}`}
                  >
                    <EllipsisVertical aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    className="min-h-11 cursor-pointer"
                    onSelect={() => setReportOpen(true)}
                  >
                    <Flag aria-hidden="true" />
                    Report review
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )
          )}
        </div>
      </div>
      {review.comment && <p className="whitespace-pre-line">{review.comment}</p>}
      <p className="text-sm text-muted-foreground tabular-nums">
        {review.visit.services.join(', ')} with {review.visit.staffName} ·{' '}
        {formatInTimeZone(review.visit.startsAt, timezone, 'dd MMM')}
      </p>

      {review.barberReply && mode !== 'edit' && (
        <div className="ml-4 rounded-lg bg-muted p-3 text-sm">
          <p className="flex flex-wrap items-center gap-1.5 font-semibold">
            <MessageSquareQuote aria-hidden="true" className="size-4" />
            Your reply
            {review.barberRepliedAt && (
              <span className="font-normal text-muted-foreground tabular-nums">
                · {formatInTimeZone(review.barberRepliedAt, timezone, 'dd MMM yyyy')}
              </span>
            )}
          </p>
          <p className="mt-1 whitespace-pre-line">{review.barberReply}</p>
          {review.canEditReply && mode === null && (
            <Button
              type="button"
              variant="ghost"
              className="mt-1 h-11 cursor-pointer px-2"
              onClick={() => setMode('edit')}
              aria-label={`Edit reply to ${review.customerName}`}
            >
              <Pencil aria-hidden="true" />
              Edit reply
            </Button>
          )}
        </div>
      )}

      {mode ? (
        <ReplyForm
          initial={mode === 'edit' ? (review.barberReply ?? '') : ''}
          pending={reply.isPending}
          submitLabel={mode === 'edit' ? 'Save reply' : 'Post reply'}
          onSubmit={submit}
          onCancel={() => setMode(null)}
        />
      ) : (
        review.canReply && (
          <div>
            <Button
              type="button"
              variant="secondary"
              className="h-11 cursor-pointer"
              onClick={() => setMode('create')}
              aria-label={`Reply to ${review.customerName}`}
            >
              <Reply aria-hidden="true" />
              Reply
            </Button>
          </div>
        )
      )}
      <ReportReviewDialog
        reviewId={review.id}
        open={reportOpen}
        onOpenChange={setReportOpen}
        onReported={() => setReported(true)}
      />
    </article>
  );
}
