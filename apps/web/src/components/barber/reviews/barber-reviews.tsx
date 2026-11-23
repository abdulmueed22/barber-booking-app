'use client';

import { AlertCircle, MessageSquareText } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ResultsPagination } from '@/components/search/results-pagination';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  DEFAULT_REVIEW_FILTERS,
  parseReviewFilters,
  reviewFiltersToUrl,
  useBarberReviews,
  type BarberReviewFilters,
} from '@/lib/queries/barber-reviews';
import { useShop } from '../barber-shell';
import { BarberReviewCard } from './barber-review-card';
import { RatingSummary } from './rating-summary';

const REPLY_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'unreplied', label: 'Unreplied' },
  { value: 'replied', label: 'Replied' },
] as const;

export function BarberReviewsSkeleton() {
  return (
    <div role="status" aria-label="Loading reviews" className="flex flex-col gap-4">
      <Skeleton className="h-56 w-full rounded-xl" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-36 w-full rounded-xl" />
      ))}
    </div>
  );
}

/** `/barber/reviews` (spec 7.3): summary, filters in the URL, and the shop's reviews with replies. */
export function BarberReviews() {
  const shop = useShop();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = parseReviewFilters(new URLSearchParams(searchParams.toString()));
  const query = useBarberReviews(filters);
  const data = query.data;

  const go = (next: BarberReviewFilters) => {
    const qs = reviewFiltersToUrl(next);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const isFiltered = filters.reply !== 'all' || filters.rating !== null;

  if (query.isPending) return <BarberReviewsSkeleton />;
  if (query.isError && !data) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Reviews could not be loaded.
          <Button
            type="button"
            variant="outline"
            className="h-11 cursor-pointer"
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (!data) return null;

  const hasAny = data.summary.count > 0 || data.meta.total > 0 || isFiltered;
  if (!hasAny) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <MessageSquareText aria-hidden="true" className="size-10 text-brand" />
        <h2 className="font-heading text-xl font-semibold">No reviews yet</h2>
        <p className="text-muted-foreground">
          Reviews appear here after customers complete a visit.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:items-start">
      <RatingSummary summary={data.summary} />
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <ToggleGroup
            type="single"
            variant="outline"
            value={filters.reply}
            onValueChange={(value) =>
              value && go({ ...filters, reply: value as BarberReviewFilters['reply'], page: 1 })
            }
            aria-label="Reply status"
            className="flex-wrap"
          >
            {REPLY_OPTIONS.map((o) => (
              <ToggleGroupItem key={o.value} value={o.value} className="h-11 cursor-pointer px-4">
                {o.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex flex-col gap-1">
            <Label htmlFor="reviews-rating" className="text-xs text-muted-foreground">
              Rating
            </Label>
            <NativeSelect
              id="reviews-rating"
              className="h-11"
              value={filters.rating === null ? '' : String(filters.rating)}
              onChange={(event) =>
                go({
                  ...filters,
                  rating: event.target.value ? Number(event.target.value) : null,
                  page: 1,
                })
              }
            >
              <NativeSelectOption value="">Any rating</NativeSelectOption>
              {[5, 4, 3, 2, 1].map((n) => (
                <NativeSelectOption key={n} value={String(n)}>
                  {n} {n === 1 ? 'star' : 'stars'}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </div>

        {query.isError && (
          <p className="text-sm text-muted-foreground">
            Couldn&apos;t refresh. Showing the last loaded reviews.
          </p>
        )}

        {data.data.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-6">
            <p className="font-medium">No reviews match these filters</p>
            <Button
              type="button"
              variant="outline"
              className="h-11 cursor-pointer"
              onClick={() => go(DEFAULT_REVIEW_FILTERS)}
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-4">
              {data.data.map((review) => (
                <li key={review.id}>
                  <BarberReviewCard review={review} timezone={shop.timezone} />
                </li>
              ))}
            </ul>
            <ResultsPagination
              page={filters.page}
              totalPages={Math.max(1, Math.ceil(data.meta.total / data.meta.limit))}
              hrefFor={(p) => {
                const qs = reviewFiltersToUrl({ ...filters, page: p });
                return qs ? `/barber/reviews?${qs}` : '/barber/reviews';
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
