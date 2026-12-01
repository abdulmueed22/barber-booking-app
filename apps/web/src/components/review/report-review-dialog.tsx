'use client';

import {
  REVIEW_REPORT_DETAILS_MAX,
  REVIEW_REPORT_REASON_LABELS,
  REVIEW_REPORT_REASONS,
  type ReviewReportReason,
} from '@barber/shared';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { useReportReview } from '@/lib/queries/reviews';

type Props = {
  reviewId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a report is accepted, or when this user had already reported it. */
  onReported: () => void;
};

/** "Report this review" with four reasons; details are required only for Other (spec 7.4). */
export function ReportReviewDialog({ reviewId, open, onOpenChange, onReported }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <ReportForm
          reviewId={reviewId}
          onClose={() => onOpenChange(false)}
          onReported={onReported}
        />
      )}
    </Dialog>
  );
}

function ReportForm({
  reviewId,
  onClose,
  onReported,
}: {
  reviewId: string;
  onClose: () => void;
  onReported: () => void;
}) {
  const reportReview = useReportReview();
  const [reason, setReason] = useState<ReviewReportReason>('spam');
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);

  const done = (message: string) => {
    toast.success(message);
    onReported();
    onClose();
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const text = details.trim();
    if (reason === 'other' && text.length < 3) {
      setError('Tell us what is wrong (at least 3 characters)');
      return;
    }
    if (text.length > REVIEW_REPORT_DETAILS_MAX) {
      setError(`Keep it under ${REVIEW_REPORT_DETAILS_MAX} characters`);
      return;
    }
    setError(null);
    reportReview.mutate(
      { id: reviewId, reason, ...(text ? { details: text } : {}) },
      {
        onSuccess: () => done('Thanks. Our team will look at it.'),
        onError: (err) => {
          const code = err instanceof ApiError ? err.code : 'UNKNOWN_ERROR';
          if (code === 'ALREADY_REPORTED') {
            done('You already reported this review.');
          } else if (code === 'FORBIDDEN') {
            toast.error("You can't report your own review.");
            onClose();
          } else if (code === 'NOT_FOUND') {
            toast.error('This review is no longer available.');
            onClose();
          } else {
            toast.error('We could not send your report. Please try again.');
          }
        },
      },
    );
  };

  return (
    <DialogContent>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Report this review</DialogTitle>
          <DialogDescription>
            Tell us what is wrong. Our team checks every report.
          </DialogDescription>
        </DialogHeader>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Reason</legend>
          <RadioGroup
            value={reason}
            onValueChange={(value) => {
              setReason(value as ReviewReportReason);
              setError(null);
            }}
            className="gap-1"
          >
            {REVIEW_REPORT_REASONS.map((r) => (
              <Label
                key={r}
                htmlFor={`report-reason-${r}`}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 font-normal hover:bg-accent"
              >
                <RadioGroupItem id={`report-reason-${r}`} value={r} />
                {REVIEW_REPORT_REASON_LABELS[r]}
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="report-details">Details</FieldLabel>
          <Textarea
            id="report-details"
            rows={3}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            aria-invalid={!!error}
            aria-describedby="report-details-help report-details-count report-details-error"
          />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <FieldDescription id="report-details-help">
              {reason === 'other' ? 'Required for Other.' : 'Optional. Required only for Other.'}
            </FieldDescription>
            <span id="report-details-count" className="text-sm text-muted-foreground tabular-nums">
              {details.length} / {REVIEW_REPORT_DETAILS_MAX}
            </span>
          </div>
          <FieldError id="report-details-error" errors={error ? [{ message: error }] : []} />
        </Field>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" className="h-11 cursor-pointer">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="submit"
            variant="outline"
            disabled={reportReview.isPending}
            className="h-11 cursor-pointer border-destructive text-destructive-text hover:bg-destructive/10 hover:text-destructive-text"
          >
            {reportReview.isPending && (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            )}
            Send report
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
