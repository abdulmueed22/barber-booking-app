'use client';

import type { BarberBooking } from '@barber/shared';
import { Footprints, Loader2 } from 'lucide-react';
import { BookingStatusBadge } from '@/components/booking/booking-status-badge';
import { customerLabel, serviceNames, timeRange } from '@/lib/barber-booking-format';
import { formatLongDate } from '@/lib/booking-format';
import { localDate } from '@/lib/calendar-layout';
import { useActionPending } from '@/lib/queries/barber-bookings';

/** A booking as a tappable card: used below 768 px and on the dashboard's schedule. */
export function AgendaItem({
  booking,
  timezone,
  onOpen,
}: {
  booking: BarberBooking;
  timezone: string;
  onOpen: (id: string) => void;
}) {
  const pending = useActionPending(booking.id);
  return (
    <button
      type="button"
      onClick={() => onOpen(booking.id)}
      className="flex min-h-11 w-full cursor-pointer flex-col gap-1 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-shadow duration-200 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
    >
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium tabular-nums">{timeRange(booking, timezone)}</span>
        <span className="flex items-center gap-2">
          {pending && (
            <Loader2
              aria-label="Saving"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
          )}
          <BookingStatusBadge status={booking.status} />
        </span>
      </span>
      <span className="flex items-center gap-1.5 font-semibold">
        {booking.isWalkIn && <Footprints aria-hidden="true" className="size-4 shrink-0" />}
        {customerLabel(booking)}
      </span>
      <span className="text-sm text-muted-foreground">
        {serviceNames(booking)} · {booking.staff.name}
      </span>
    </button>
  );
}

/** The calendar below 768 px (spec 6.2): no grid, bookings as cards, one section per day. */
export function AgendaList({
  dates,
  bookings,
  timezone,
  onOpen,
}: {
  dates: string[];
  bookings: BarberBooking[];
  timezone: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      {dates.map((date) => {
        const day = bookings.filter((b) => localDate(b.startsAt, timezone) === date);
        return (
          <section key={date} aria-labelledby={`agenda-${date}`} className="flex flex-col gap-2">
            {dates.length > 1 && (
              <h2
                id={`agenda-${date}`}
                className="sticky top-14 z-10 bg-background py-1 text-sm font-semibold lg:top-0"
              >
                {formatLongDate(date)}
              </h2>
            )}
            {day.length === 0 ? (
              <p className="text-sm text-muted-foreground">No bookings</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {day.map((b) => (
                  <li key={b.id}>
                    <AgendaItem booking={b} timezone={timezone} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
