'use client';

import type { BookingTab } from '@barber/shared';
import { AlertCircle, CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ResultsPagination } from '@/components/search/results-pagination';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { MY_BOOKINGS_PAGE_SIZE, useMyBookings } from '@/lib/queries/bookings';
import { BookingCard } from './booking-card';

const TABS: { tab: BookingTab; label: string }[] = [
  { tab: 'upcoming', label: 'Upcoming' },
  { tab: 'past', label: 'Past' },
];

function pageFrom(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function MyBookingsSkeleton() {
  return (
    <div role="status" aria-label="Loading bookings" className="flex flex-col gap-4">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-40 w-full rounded-xl" />
      ))}
    </div>
  );
}

type Props = {
  /** Extra action on finished bookings (Book again, 5.7). */
  pastAction?: (booking: import('@barber/shared').BookingSummary) => React.ReactNode;
};

/**
 * Upcoming and past tabs synced to `?tab=` and `?page=`. The tabs are links, so Back and deep links work
 * (spec 5.6).
 */
export function MyBookings({ pastAction }: Props) {
  const params = useSearchParams();
  const tab: BookingTab = params.get('tab') === 'past' ? 'past' : 'upcoming';
  const page = pageFrom(params.get('page'));
  const bookings = useMyBookings(tab, page);

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Booking lists">
        <ul className="inline-flex gap-1 rounded-lg bg-muted p-1">
          {TABS.map((t) => (
            <li key={t.tab}>
              <Link
                href={t.tab === 'upcoming' ? '/account/bookings' : '/account/bookings?tab=past'}
                aria-current={t.tab === tab ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center rounded-md px-5 text-sm font-medium transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none',
                  t.tab === tab
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {bookings.isPending ? (
        <MyBookingsSkeleton />
      ) : bookings.isError ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>We couldn&apos;t load your bookings.</AlertTitle>
          <AlertDescription>
            <Button
              variant="outline"
              className="mt-2 h-11 cursor-pointer"
              onClick={() => void bookings.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : bookings.data.meta.total === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-14 text-center">
          <CalendarDays aria-hidden="true" className="size-10 text-brand" />
          <h2 className="font-heading text-xl font-semibold">
            {tab === 'upcoming' ? 'No upcoming bookings' : 'No past bookings yet'}
          </h2>
          {tab === 'upcoming' && (
            <Button
              asChild
              className="mt-2 h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
            >
              <Link href="/shops">Find a barber</Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {bookings.data.data.map((booking) => (
              <li key={booking.id}>
                <BookingCard booking={booking} pastAction={pastAction?.(booking)} />
              </li>
            ))}
          </ul>
          <ResultsPagination
            page={page}
            totalPages={Math.ceil(bookings.data.meta.total / MY_BOOKINGS_PAGE_SIZE)}
            hrefFor={(p) =>
              `/account/bookings?${new URLSearchParams({
                ...(tab === 'past' ? { tab } : {}),
                page: String(p),
              }).toString()}`
            }
          />
        </>
      )}
    </div>
  );
}
