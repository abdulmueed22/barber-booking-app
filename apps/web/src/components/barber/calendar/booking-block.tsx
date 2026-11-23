'use client';

import type { BarberBooking } from '@barber/shared';
import { Footprints, Loader2 } from 'lucide-react';
import { BOOKING_STATUS_ICONS } from '@/components/booking/booking-status-badge';
import { blockLabel, customerLabel, serviceNames, timeRange } from '@/lib/barber-booking-format';
import { bookingStatusLabel, bookingStatusTone } from '@/lib/booking-status';
import type { LaidOut } from '@/lib/calendar-layout';
import { initials } from '@/lib/format';
import { useActionPending } from '@/lib/queries/barber-bookings';
import { cn } from '@/lib/utils';

/** One booking on the time grid (spec 6.2). A real button, coloured by status with an icon and label. */
export function BookingBlock({
  booking,
  layout,
  timezone,
  showStaff,
  onOpen,
}: {
  booking: BarberBooking;
  layout: LaidOut;
  timezone: string;
  /** Week view with "All staff": show the staff member's initials. */
  showStaff: boolean;
  onOpen: (id: string) => void;
}) {
  const pending = useActionPending(booking.id);
  const Icon = BOOKING_STATUS_ICONS[booking.status];
  const compact = layout.height < 48; // shorter than 30 minutes
  const width = 100 / layout.lanes;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(booking.id);
      }}
      aria-label={blockLabel(booking, timezone, bookingStatusLabel(booking.status))}
      style={{
        top: layout.top,
        height: layout.height,
        left: `calc(${layout.lane * width}% + 2px)`,
        width: `calc(${width}% - 4px)`,
      }}
      className={cn(
        'absolute z-10 flex cursor-pointer flex-col overflow-hidden rounded-lg px-2 py-1 text-left text-xs shadow-sm transition-shadow duration-200 hover:shadow-md focus-visible:z-20 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none',
        bookingStatusTone(booking.status),
      )}
    >
      <span className="flex items-center gap-1 font-medium">
        {pending ? (
          <Loader2
            aria-hidden="true"
            className="size-3 shrink-0 animate-spin motion-reduce:animate-none"
          />
        ) : (
          <Icon aria-hidden="true" className="size-3 shrink-0" />
        )}
        <span
          className={cn('truncate tabular-nums', booking.status === 'cancelled' && 'line-through')}
        >
          {timeRange(booking, timezone)}
        </span>
        {compact && <span className="truncate font-normal">· {customerLabel(booking)}</span>}
        {compact && showStaff && (
          <span className="ml-auto shrink-0 rounded bg-background/90 px-1 text-[0.65rem] font-semibold text-foreground">
            {initials(booking.staff.name)}
          </span>
        )}
      </span>
      {!compact && (
        <>
          <span className="flex items-center gap-1 truncate font-semibold">
            {booking.isWalkIn && <Footprints aria-hidden="true" className="size-3 shrink-0" />}
            <span className="truncate">{customerLabel(booking)}</span>
          </span>
          <span className="truncate opacity-90">{serviceNames(booking)}</span>
        </>
      )}
      {showStaff && !compact && (
        <span className="absolute right-1 bottom-1 rounded bg-background/90 px-1 text-[0.65rem] font-semibold text-foreground">
          {initials(booking.staff.name)}
        </span>
      )}
    </button>
  );
}
