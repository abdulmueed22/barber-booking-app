'use client';

import { REVIEW_PAGE_LIMIT, type MyReview } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, MessageSquareText } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ResultsPagination } from '@/components/search/results-pagination';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMyReviews } from '@/lib/queries/reviews';
import { MyReviewCard } from './my-review-card';
import { ReviewDialog } from './review-dialog';

function pageFrom(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function MyReviewsSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews" className="flex flex-col gap-4">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-44 w-full rounded-xl" />
      ))}
    </div>
  );
}

/**
 * The customer's reviews with the page in `?page=` (spec 7.2). `?edit=<id>` (from a booking's
 * "Edit review") opens that review's dialog once it is on the page.
 */
export function MyReviewsList() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const page = pageFrom(params.get('page'));
  const reviews = useMyReviews(page);
  const [editing, setEditing] = useState<MyReview | null>(null);
  // The `?edit=` id the customer already closed: the URL keeps it until router.replace lands, and the
  // dialog must not open again in between.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const editParam = params.get('edit');
  const fromLink =
    editParam && editParam !== dismissed && editing === null
      ? reviews.data?.data.find((r) => r.id === editParam && r.canEdit)
      : undefined;
  const current = editing ?? fromLink ?? null;

  const close = (open: boolean) => {
    if (open) return;
    setEditing(null);
    if (editParam) {
      setDismissed(editParam);
      const next = new URLSearchParams(params);
      next.delete('edit');
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }
  };

  if (reviews.isPending) return <MyReviewsSkeleton />;
  if (reviews.isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load your reviews.</AlertTitle>
        <AlertDescription>
          <Button
            variant="outline"
            className="mt-2 h-11 cursor-pointer"
            onClick={() => void reviews.refetch()}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (reviews.data.meta.total === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <MessageSquareText aria-hidden="true" className="size-10 text-brand" />
        <h2 className="font-heading text-xl font-semibold">No reviews yet</h2>
        <p className="text-muted-foreground">
          After a completed visit, you can review it from My bookings.
        </p>
        <Button asChild variant="outline" className="mt-2 h-11 cursor-pointer">
          <Link href="/account/bookings?tab=past">Past bookings</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-4">
        {reviews.data.data.map((review) => (
          <li key={review.id}>
            <MyReviewCard review={review} onEdit={setEditing} />
          </li>
        ))}
      </ul>
      <ResultsPagination
        page={page}
        totalPages={Math.ceil(reviews.data.meta.total / REVIEW_PAGE_LIMIT)}
        hrefFor={(p) => `/account/reviews?page=${p}`}
      />
      {current && (
        <ReviewDialog
          open
          onOpenChange={close}
          target={{
            mode: 'edit',
            reviewId: current.id,
            bookingId: current.bookingId,
            rating: current.rating,
            comment: current.comment,
            shopName: current.shop.name,
            visitLabel: `${formatInTimeZone(current.visit.startsAt, current.shop.timezone, 'dd MMM yyyy')} · ${current.visit.services.join(', ')}`,
          }}
        />
      )}
    </>
  );
}
