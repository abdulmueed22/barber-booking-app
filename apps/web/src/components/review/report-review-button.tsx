'use client';

import { Check, Flag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/queries/auth';
import { useHydrated } from '@/lib/use-hydrated';
import { ReportReviewDialog } from './report-review-dialog';

type Props = {
  reviewId: string;
  authorName: string;
  /** The shop page to come back to after login; omitted on pages only logged-in users see. */
  shopSlug?: string;
};

/**
 * "Report" on a review (spec 7.4). Guests get a login link that returns to the reviews. The cached public
 * page cannot know who is viewing, so the button shows on every review and the API decides (§6 Q11).
 */
export function ReportReviewButton({ reviewId, authorName, shopSlug }: Props) {
  const me = useMe();
  // The server renders the pending (disabled) button; the first client render must match it, even when the
  // session is already in the query cache (Phase 7 hydration mismatch).
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const label = `Report review by ${authorName}`;
  const className = 'h-11 cursor-pointer gap-1.5 px-2 text-muted-foreground hover:text-foreground';

  if (reported) {
    return (
      <span className="inline-flex h-11 items-center gap-1.5 px-2 text-sm text-muted-foreground">
        <Check aria-hidden="true" className="size-4" />
        Reported
      </span>
    );
  }

  if (hydrated && me.data === null && shopSlug) {
    return (
      <Button asChild variant="ghost" className={className}>
        <Link
          href={`/login?next=${encodeURIComponent(`/shops/${shopSlug}#reviews`)}`}
          aria-label={label}
        >
          <Flag aria-hidden="true" />
          Report
        </Link>
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className={className}
        aria-label={label}
        disabled={!hydrated || me.isPending}
        onClick={() => setOpen(true)}
      >
        <Flag aria-hidden="true" />
        Report
      </Button>
      <ReportReviewDialog
        reviewId={reviewId}
        open={open}
        onOpenChange={setOpen}
        onReported={() => setReported(true)}
      />
    </>
  );
}
