import type { BookingSummary } from '@barber/shared';
import { CalendarClock, Store, UserRound } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/booking-format';
import { isUpcoming } from '@/lib/booking-status';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { formatPrice } from '@/lib/format';
import { BookingReviewAction } from '@/components/review/booking-review-action';
import { BookAgainLink } from './book-again-link';
import { BookingChangeActions } from './booking-change-actions';
import { BookingStatusBadge } from './booking-status-badge';

type Props = { booking: BookingSummary };

/** One booking in My bookings (spec 5.6). Cards stack at 360 px; actions wrap. */
export function BookingCard({ booking }: Props) {
  const upcoming = isUpcoming(booking);
  return (
    <article className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        {booking.shop.logoUrl ? (
          <Image
            src={cloudinaryImageUrl(booking.shop.logoUrl, 96)}
            alt={booking.shop.name}
            width={48}
            height={48}
            className="size-12 shrink-0 rounded-full border border-border object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          >
            <Store className="size-5" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-lg leading-snug font-semibold">
              <Link
                href={`/shops/${booking.shop.slug}`}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-sm hover:text-brand focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                {booking.shop.name}
              </Link>
            </h2>
            <BookingStatusBadge status={booking.status} />
          </div>
          <p className="flex items-center gap-2 text-sm tabular-nums">
            <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" />
            {formatDateTime(booking.startsAt, booking.shop.timezone)}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {booking.services.map((s) => s.name).join(', ')}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-2 text-muted-foreground">
              <UserRound aria-hidden="true" className="size-4" />
              {booking.staff.name}
            </span>
            <span className="font-semibold tabular-nums">{formatPrice(booking.totalPrice)}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" className="h-11 cursor-pointer">
          <Link
            href={`/account/bookings/${booking.id}`}
            aria-label={`View booking at ${booking.shop.name}`}
          >
            View
          </Link>
        </Button>
        {upcoming ? (
          <BookingChangeActions booking={booking} />
        ) : (
          <>
            <BookingReviewAction booking={booking} />
            <BookAgainLink booking={booking} />
          </>
        )}
      </div>
    </article>
  );
}
