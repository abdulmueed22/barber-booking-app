'use client';

import { dateInZone } from '@barber/shared';
import { AlertCircle, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { ResultsPagination } from '@/components/search/results-pagination';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  DEFAULT_FILTERS,
  filtersToQuery,
  filtersToUrl,
  isDefaultFilters,
  parseFilters,
  withFilter,
  type BookingFilters,
} from '@/lib/barber-bookings-filters';
import { useStaff } from '@/lib/queries/barber';
import { useBarberBookings } from '@/lib/queries/barber-bookings';
import { useShop } from '../barber-shell';
import { BookingSheet } from './booking-sheet';
import { BookingsFilters } from './bookings-filters';
import { BookingListCard, BookingsTable } from './bookings-table';

/** `/barber/bookings` (spec 6.3): every booking of the shop, filtered through the URL, paged by the server. */
export function BarberBookings() {
  const shop = useShop();
  const tz = shop.timezone;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isMobile = useIsMobile(768);
  const today = dateInZone(new Date(), tz);
  const filters = parseFilters(new URLSearchParams(searchParams.toString()));
  const apiQuery = filtersToQuery(filters, today);
  const query = useBarberBookings(apiQuery);
  const staffQuery = useStaff();
  const [openId, setOpenId] = useState<string | null>(null);

  const go = useCallback(
    (next: BookingFilters) => {
      const qs = filtersToUrl(next);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname],
  );
  const searchKey = searchParams.toString();
  const onChange = useCallback(
    (patch: Partial<Omit<BookingFilters, 'page'>>) =>
      go(withFilter(parseFilters(new URLSearchParams(searchKey)), patch)),
    [go, searchKey],
  );
  const onClear = () => go({ ...DEFAULT_FILTERS, page: 1 });

  const data = query.data;
  const selected = data?.data.find((b) => b.id === openId) ?? null;
  const totalPages = data ? Math.max(1, Math.ceil(data.meta.total / data.meta.limit)) : 1;
  const firstShown = data && data.meta.total > 0 ? (data.meta.page - 1) * data.meta.limit + 1 : 0;
  const lastShown = data ? firstShown + data.data.length - Math.min(1, data.data.length) : 0;

  return (
    <div className="flex flex-col gap-5">
      <BookingsFilters
        filters={filters}
        staff={staffQuery.data ?? []}
        onChange={onChange}
        onClear={onClear}
      />

      {query.isPending ? (
        <div role="status" aria-label="Loading bookings" className="flex flex-col gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      ) : query.isError && !data ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Bookings could not be loaded.
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : data && data.data.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-6">
          {isDefaultFilters(filters) && filters.preset === 'upcoming' ? (
            <>
              <p className="font-medium">No upcoming bookings.</p>
              <p className="text-sm text-muted-foreground">
                Share your shop page to get your next booking, or look at past bookings.
              </p>
              {shop.status === 'approved' && (
                <Link
                  href={`/shops/${shop.slug}`}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  View your shop page
                </Link>
              )}
            </>
          ) : (
            <>
              <p className="font-medium">No bookings match these filters.</p>
              <Button
                type="button"
                variant="outline"
                className="h-11 cursor-pointer"
                onClick={onClear}
              >
                Clear filters
              </Button>
            </>
          )}
        </div>
      ) : data ? (
        <>
          {query.isError && (
            <p className="text-sm text-muted-foreground">
              Couldn&apos;t refresh. Showing the last loaded bookings.
            </p>
          )}
          {isMobile ? (
            <ul className="flex flex-col gap-3">
              {data.data.map((b) => (
                <li key={b.id}>
                  <BookingListCard booking={b} timezone={tz} onOpen={setOpenId} />
                </li>
              ))}
            </ul>
          ) : (
            <BookingsTable bookings={data.data} timezone={tz} onOpen={setOpenId} />
          )}
          <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
            Showing {firstShown}–{lastShown} of {data.meta.total} bookings
          </p>
          <ResultsPagination
            page={filters.page}
            totalPages={totalPages}
            hrefFor={(page) => {
              const qs = filtersToUrl({ ...filters, page });
              return qs ? `${pathname}?${qs}` : pathname;
            }}
          />
        </>
      ) : null}

      <BookingSheet
        booking={selected}
        timezone={tz}
        onOpenChange={(open) => !open && setOpenId(null)}
      />
    </div>
  );
}
