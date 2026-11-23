'use client';

import type { BookingDetail as Booking } from '@barber/shared';
import { AlertCircle, ArrowLeft, CalendarClock, Phone, UserRound } from 'lucide-react';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/booking-format';
import { isUpcoming } from '@/lib/booking-status';
import { formatDuration, formatPrice } from '@/lib/format';
import { useBooking } from '@/lib/queries/bookings';
import { AddToCalendarButton, DirectionsLink } from './booking-actions';
import { BookingReviewAction } from '@/components/review/booking-review-action';
import { BookAgainLink } from './book-again-link';
import { BookingChangeActions } from './booking-change-actions';
import { BookingStatusBadge } from './booking-status-badge';
import { BookingDetailSkeleton, BookingNotFound } from './booking-success';

const ACTOR_LABELS: Record<NonNullable<Booking['cancelledBy']>, string> = {
  customer: 'you',
  barber: 'the shop',
  admin: 'an admin',
  system: 'the system',
};

type Props = { id: string };

/** `/account/bookings/[id]` (spec 5.6). */
export function BookingDetail({ id }: Props) {
  const query = useBooking(id);

  if (query.isPending) return <BookingDetailSkeleton />;
  if (query.isError) {
    if (query.error instanceof ApiError && [400, 403, 404].includes(query.error.status)) {
      return <BookingNotFound />;
    }
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load this booking.</AlertTitle>
        <AlertDescription>
          <Button
            variant="outline"
            className="mt-2 h-11 cursor-pointer"
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const b = query.data;
  const upcoming = isUpcoming(b);
  const duration = b.services.reduce((sum, s) => sum + s.durationMin, 0);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/account/bookings"
        className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        My bookings
      </Link>

      <header className="flex flex-col gap-2">
        <BookingStatusBadge status={b.status} />
        <h1 className="flex items-center gap-2 font-heading text-2xl font-semibold tabular-nums sm:text-3xl">
          <CalendarClock aria-hidden="true" className="size-6 text-muted-foreground" />
          {formatDateTime(b.startsAt, b.shop.timezone)}
        </h1>
        <p className="text-sm text-muted-foreground tabular-nums">{formatDuration(duration)}</p>
      </header>

      <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">
          <Link
            href={`/shops/${b.shop.slug}`}
            className="cursor-pointer hover:text-brand focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            {b.shop.name}
          </Link>
        </h2>
        {(b.shop.address || b.shop.city) && (
          <p className="text-sm text-muted-foreground">
            {[b.shop.address, b.shop.city].filter(Boolean).join(', ')}
          </p>
        )}
        {b.shop.phone && (
          <a
            href={`tel:${b.shop.phone}`}
            className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-brand hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <Phone aria-hidden="true" className="size-4" />
            {b.shop.phone}
          </a>
        )}
        <p className="flex items-center gap-2 text-sm">
          <UserRound aria-hidden="true" className="size-4 text-muted-foreground" />
          {b.staff.name}
        </p>
      </section>

      <section aria-labelledby="services-heading" className="flex flex-col gap-2">
        <h2 id="services-heading" className="font-heading text-lg font-semibold">
          Services
        </h2>
        <table className="w-full text-sm">
          <tbody>
            {b.services.map((s) => (
              <tr key={s.serviceId} className="border-b border-border">
                <td className="py-2">{s.name}</td>
                <td className="py-2 text-muted-foreground tabular-nums">
                  {formatDuration(s.durationMin)}
                </td>
                <td className="py-2 text-right tabular-nums">{formatPrice(s.price)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2} className="pt-2 text-left font-semibold">
                Total
              </th>
              <td className="pt-2 text-right font-semibold tabular-nums">
                {formatPrice(b.totalPrice)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {b.note && (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-medium">Your note:</span> {b.note}
        </p>
      )}

      {b.status === 'cancelled' && (
        <section className="rounded-xl border border-border p-4 text-sm">
          <p>
            Cancelled by {b.cancelledBy ? ACTOR_LABELS[b.cancelledBy] : 'the shop'}
            {b.cancelledAt ? ` on ${formatDateTime(b.cancelledAt, b.shop.timezone)}` : ''}.
          </p>
          {b.cancelReason && <p className="mt-1 text-muted-foreground">Reason: {b.cancelReason}</p>}
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {upcoming && <AddToCalendarButton booking={b} />}
        <DirectionsLink shop={b.shop} />
        {upcoming ? (
          <BookingChangeActions booking={b} />
        ) : (
          <>
            <BookingReviewAction booking={b} />
            <BookAgainLink booking={b} />
          </>
        )}
      </div>
    </div>
  );
}
