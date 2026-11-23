import type { Paginated, PublicReview } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, MessageSquareQuote } from 'lucide-react';
import Link from 'next/link';
import { ReportReviewButton } from '@/components/review/report-review-button';
import { RatingStars } from '@/components/shop/rating-stars';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getShopReviews } from '@/lib/public-api';

const linkClass =
  'inline-flex min-h-11 w-fit cursor-pointer items-center rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none';

export function ReviewsList({
  reviews,
  timezone,
  slug,
  page,
}: {
  reviews: Paginated<PublicReview> | null;
  timezone: string;
  slug: string;
  page: number;
}) {
  if (reviews === null) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription>
          <p>
            We couldn&apos;t load reviews right now.{' '}
            <Link href={`/shops/${slug}#reviews`} className="font-medium underline">
              Try again
            </Link>
          </p>
        </AlertDescription>
      </Alert>
    );
  }
  if (reviews.meta.total === 0) {
    return <p className="text-muted-foreground">No reviews yet.</p>;
  }
  const hasMore = reviews.meta.page * reviews.meta.limit < reviews.meta.total;
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {reviews.data.map((r) => (
          <li key={r.id} className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{r.authorName}</p>
              <time dateTime={r.createdAt} className="text-sm text-muted-foreground tabular-nums">
                {formatInTimeZone(r.createdAt, timezone, 'dd MMM yyyy')}
              </time>
            </div>
            <RatingStars avg={r.rating} count={1} showCount={false} className="mt-1" />
            {r.comment && <p className="mt-2 whitespace-pre-line">{r.comment}</p>}
            {r.barberReply && (
              <div className="mt-3 ml-4 rounded-lg bg-muted p-3 text-sm">
                <p className="flex items-center gap-1.5 font-semibold">
                  <MessageSquareQuote aria-hidden="true" className="size-4" />
                  Reply from the shop
                </p>
                <p className="mt-1 whitespace-pre-line">{r.barberReply}</p>
              </div>
            )}
            <div className="mt-2 flex justify-end">
              <ReportReviewButton reviewId={r.id} authorName={r.authorName} shopSlug={slug} />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-6">
        {page > 1 && (
          <Link
            href={`/shops/${slug}${page > 2 ? `?reviewsPage=${page - 1}` : ''}#reviews`}
            className={linkClass}
          >
            Newer reviews
          </Link>
        )}
        {hasMore && (
          <Link href={`/shops/${slug}?reviewsPage=${page + 1}#reviews`} className={linkClass}>
            Show more reviews
          </Link>
        )}
      </div>
    </div>
  );
}

/** Loads one page of reviews. A failure stays inside this section. */
export async function ReviewsSection({
  shopId,
  slug,
  timezone,
  page,
}: {
  shopId: string;
  slug: string;
  timezone: string;
  page: number;
}) {
  let reviews: Paginated<PublicReview> | null;
  try {
    reviews = await getShopReviews(shopId, page);
  } catch {
    reviews = null;
  }
  return <ReviewsList reviews={reviews} timezone={timezone} slug={slug} page={page} />;
}
