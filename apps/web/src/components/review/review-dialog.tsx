'use client';

import { REVIEW_COMMENT_MAX } from '@barber/shared';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { useCreateReview, useRefreshReviewState, useUpdateReview } from '@/lib/queries/reviews';
import { StarRatingInput } from './star-rating-input';

/** What the dialog reviews: a booking (create) or an existing review (edit). */
export type ReviewTarget = {
  bookingId: string;
  shopName: string;
  /** Visit date and services, shown as the caption. */
  visitLabel: string;
} & (
  { mode: 'create' } | { mode: 'edit'; reviewId: string; rating: number; comment: string | null }
);

type Props = {
  target: ReviewTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Codes that mean the page is stale: shown at the top of the dialog, and the booking refetches. */
const STALE_CODES = new Set([
  'REVIEW_EXISTS',
  'REVIEW_EDIT_CLOSED',
  'REVIEW_HIDDEN',
  'REVIEW_NOT_ALLOWED',
]);

function fieldErrors(error: ApiError): { rating?: string; comment?: string } {
  const details = error.details as { fieldErrors?: Record<string, string[]> } | undefined;
  return {
    rating: details?.fieldErrors?.rating?.[0],
    comment: details?.fieldErrors?.comment?.[0],
  };
}

/** Write or edit a review: stars and an optional comment (spec 7.2). The form resets each time it opens. */
export function ReviewDialog({ target, open, onOpenChange }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <ReviewForm target={target} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function ReviewForm({ target, onClose }: { target: ReviewTarget; onClose: () => void }) {
  const editing = target.mode === 'edit';
  const create = useCreateReview();
  const update = useUpdateReview();
  const refresh = useRefreshReviewState();
  const firstStar = useRef<HTMLInputElement>(null);
  const [rating, setRating] = useState<number | null>(editing ? target.rating : null);
  const [comment, setComment] = useState(editing ? (target.comment ?? '') : '');
  const [errors, setErrors] = useState<{ rating?: string; comment?: string }>({});
  const [alert, setAlert] = useState<string | null>(null);
  const pending = create.isPending || update.isPending;
  const used = comment.length;
  const nearLimit = REVIEW_COMMENT_MAX - used <= 100;

  const onError = (error: unknown) => {
    if (error instanceof ApiError) {
      if (STALE_CODES.has(error.code)) {
        setAlert(error.message);
        refresh(target.bookingId);
        return;
      }
      if (error.code === 'VALIDATION_ERROR') {
        const fields = fieldErrors(error);
        if (fields.rating || fields.comment) {
          setErrors(fields);
          return;
        }
      }
      if (error.code === 'RATE_LIMITED') {
        setAlert(error.message);
        return;
      }
    }
    setAlert('We could not save your review. Please try again.');
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setAlert(null);
    if (rating === null) {
      setErrors({ rating: 'Pick 1 to 5 stars' });
      firstStar.current?.focus();
      return;
    }
    if (used > REVIEW_COMMENT_MAX) {
      setErrors({ comment: `Keep it under ${REVIEW_COMMENT_MAX} characters` });
      return;
    }
    setErrors({});
    if (target.mode === 'edit') {
      update.mutate(
        { id: target.reviewId, rating, comment: comment.trim() === '' ? null : comment },
        {
          onSuccess: () => {
            toast.success('Review updated');
            onClose();
          },
          onError,
        },
      );
    } else {
      create.mutate(
        { bookingId: target.bookingId, rating, ...(comment.trim() ? { comment } : {}) },
        {
          onSuccess: () => {
            toast.success('Thanks for your review');
            onClose();
          },
          onError,
        },
      );
    }
  };

  return (
    <DialogContent
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        firstStar.current?.focus();
      }}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Review {target.shopName}</DialogTitle>
          <DialogDescription className="tabular-nums">{target.visitLabel}</DialogDescription>
        </DialogHeader>
        {alert && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>{alert}</AlertDescription>
          </Alert>
        )}
        <Field data-invalid={!!errors.rating}>
          <StarRatingInput
            value={rating}
            onChange={(n) => {
              setRating(n);
              setErrors((e) => ({ ...e, rating: undefined }));
            }}
            firstRef={firstStar}
            invalid={!!errors.rating}
            errorId="review-rating-error"
          />
          <FieldError
            id="review-rating-error"
            errors={errors.rating ? [{ message: errors.rating }] : []}
          />
        </Field>
        <Field data-invalid={!!errors.comment}>
          <FieldLabel htmlFor="review-comment">Comment (optional)</FieldLabel>
          <Textarea
            id="review-comment"
            rows={4}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            aria-invalid={!!errors.comment}
            aria-describedby="review-comment-help review-comment-count review-comment-error"
          />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <FieldDescription id="review-comment-help">
              What went well, what could be better?
            </FieldDescription>
            <span
              id="review-comment-count"
              aria-live={nearLimit ? 'polite' : 'off'}
              className={
                used > REVIEW_COMMENT_MAX
                  ? 'text-sm text-destructive-text tabular-nums'
                  : 'text-sm text-muted-foreground tabular-nums'
              }
            >
              {used} / {REVIEW_COMMENT_MAX}
            </span>
          </div>
          <FieldError
            id="review-comment-error"
            errors={errors.comment ? [{ message: errors.comment }] : []}
          />
        </Field>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="h-11 cursor-pointer">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="submit"
            disabled={pending}
            className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
          >
            {pending && (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            )}
            {editing ? 'Save changes' : 'Post review'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
