'use client';

import {
  AlertCircle,
  CalendarClock,
  CircleCheck,
  Clock,
  MapPin,
  SearchX,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/booking-format';
import { formatPrice } from '@/lib/format';
import { useBooking } from '@/lib/queries/bookings';
import { AddToCalendarButton, DirectionsLink } from './booking-actions';
import { BookingStatusBadge } from './booking-status-badge';

/** "Booking not found" for 403 and 404 alike: another customer's id reveals nothing. */
export function BookingNotFound() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-14 text-center">
      <SearchX aria-hidden="true" className="size-10 text-muted-foreground" />
      <h1 className="font-heading text-2xl font-semibold">Booking not found</h1>
      <Button asChild variant="outline" className="h-11">
        <Link href="/account/bookings">My bookings</Link>
      </Button>
    </div>
  );
}

export function BookingDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading booking" className="flex flex-col gap-4">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

/** `/book/success/[id]` (spec 5.5). */
export function BookingSuccess({ id }: { id: string }) {
  const booking = useBooking(id);

  if (booking.isPending) return <BookingDetailSkeleton />;
  if (booking.isError) {
    if (booking.error instanceof ApiError && [400, 403, 404].includes(booking.error.status)) {
      return <BookingNotFound />;
    }
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load your booking.</AlertTitle>
        <AlertDescription>
          <Button
            variant="outline"
            className="mt-2 h-11 cursor-pointer"
            onClick={() => void booking.refetch()}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const b = booking.data;
  const pending = b.status === 'pending';
  return (
    <div className="flex flex-col gap-6 rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex flex-col items-center gap-2 text-center">
        {pending ? (
          <Clock aria-hidden="true" className="size-12 text-warning-text" />
        ) : (
          <CircleCheck aria-hidden="true" className="size-12 text-success-text" />
        )}
        <h1 className="font-heading text-3xl font-semibold">
          {pending ? 'Request sent' : "You're booked"}
        </h1>
        <BookingStatusBadge status={b.status} />
        {pending && (
          <p className="text-sm text-muted-foreground">
            The shop will confirm your booking. We&apos;ll show it in My bookings.
          </p>
        )}
      </div>

      <dl className="flex flex-col gap-3 text-sm">
        <div className="flex items-start gap-3">
          <dt className="sr-only">Shop</dt>
          <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <dd>
            <span className="block font-heading text-lg font-semibold">{b.shop.name}</span>
            {[b.shop.address, b.shop.city].filter(Boolean).join(', ')}
          </dd>
        </div>
        <div className="flex items-center gap-3">
          <dt className="sr-only">Date and time</dt>
          <CalendarClock aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <dd className="tabular-nums">{formatDateTime(b.startsAt, b.shop.timezone)}</dd>
        </div>
        <div className="flex items-center gap-3">
          <dt className="sr-only">Barber</dt>
          <UserRound aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <dd>{b.staff.name}</dd>
        </div>
      </dl>

      <ul className="flex flex-col gap-2 border-t border-border pt-4 text-sm" aria-label="Services">
        {b.services.map((s) => (
          <li key={s.serviceId} className="flex justify-between gap-3">
            <span>{s.name}</span>
            <span className="tabular-nums">{formatPrice(s.price)}</span>
          </li>
        ))}
        <li className="flex justify-between gap-3 border-t border-border pt-2 font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{formatPrice(b.totalPrice)}</span>
        </li>
      </ul>
      {b.note && (
        <p className="rounded-lg bg-muted p-3 text-sm">
          <span className="font-medium">Your note:</span> {b.note}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <AddToCalendarButton booking={b} />
        <DirectionsLink shop={b.shop} />
        <Button
          asChild
          className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          <Link href="/account/bookings">View my bookings</Link>
        </Button>
        <Button asChild variant="ghost" className="h-11 cursor-pointer">
          <Link href={`/shops/${b.shop.slug}`}>Back to shop</Link>
        </Button>
      </div>
    </div>
  );
}
