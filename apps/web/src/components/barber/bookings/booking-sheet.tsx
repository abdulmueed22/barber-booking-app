'use client';

import type { BarberBooking } from '@barber/shared';
import { Footprints, Mail, Phone } from 'lucide-react';
import { BookingStatusBadge } from '@/components/booking/booking-status-badge';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  cancelledByLabel,
  customerLabel,
  dayAndTime,
  dayLabel,
  timeRange,
} from '@/lib/barber-booking-format';
import { formatDateTime } from '@/lib/booking-format';
import { formatPrice } from '@/lib/format';
import { BookingActionButtons } from './booking-action-buttons';

const linkClass =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none';

/**
 * Booking details and actions (spec 6.2). Right side from 768 px, bottom sheet below. Radix moves focus in,
 * closes on Esc, and returns focus to the block that opened it.
 */
export function BookingSheet({
  booking,
  timezone,
  onOpenChange,
}: {
  booking: BarberBooking | null;
  timezone: string;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile(768);
  return (
    <Sheet open={booking !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className={
          isMobile
            ? 'max-h-[90dvh] overflow-y-auto rounded-t-xl'
            : 'w-full overflow-y-auto sm:max-w-md'
        }
      >
        {booking && <BookingDetails booking={booking} timezone={timezone} />}
      </SheetContent>
    </Sheet>
  );
}

function BookingDetails({ booking, timezone }: { booking: BarberBooking; timezone: string }) {
  const who = customerLabel(booking);
  return (
    <>
      <SheetHeader className="gap-2">
        <BookingStatusBadge status={booking.status} />
        <SheetTitle className="font-heading text-xl">{who}</SheetTitle>
        <SheetDescription className="tabular-nums">
          {dayLabel(booking.startsAt, timezone)}, {timeRange(booking, timezone)}
        </SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-5 px-4 pb-6">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Barber</dt>
          <dd>{booking.staff.name}</dd>
          <dt className="text-muted-foreground">Customer</dt>
          <dd className="flex flex-col">
            {booking.customer ? (
              <>
                <span>{booking.customer.name}</span>
                {booking.customer.phone && (
                  <a href={`tel:${booking.customer.phone}`} className={linkClass}>
                    <Phone aria-hidden="true" className="size-4" />
                    {booking.customer.phone}
                  </a>
                )}
                <a href={`mailto:${booking.customer.email}`} className={`${linkClass} break-all`}>
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  {booking.customer.email}
                </a>
              </>
            ) : (
              <span className="inline-flex items-center gap-2">
                <Footprints aria-hidden="true" className="size-4" />
                {who}
              </span>
            )}
          </dd>
        </dl>

        <Separator />

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Services</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {booking.services.map((s) => (
              <li key={s.serviceId} className="flex justify-between gap-4">
                <span>{s.name}</span>
                <span className="tabular-nums">{formatPrice(s.price)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatPrice(booking.totalPrice)}</span>
          </p>
        </div>

        {booking.note && (
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">Note</h3>
            <p className="text-sm whitespace-pre-line">{booking.note}</p>
          </div>
        )}

        {booking.status === 'cancelled' && booking.cancelledAt && (
          <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm">
            <p>
              Cancelled by {cancelledByLabel(booking.cancelledBy)} on{' '}
              {formatDateTime(booking.cancelledAt, timezone)}.
            </p>
            {booking.cancelReason && (
              <p className="text-muted-foreground">“{booking.cancelReason}”</p>
            )}
          </div>
        )}

        <BookingActionButtons
          booking={booking}
          customerLabel={who}
          timeLabel={dayAndTime(booking.startsAt, timezone)}
        />
      </div>
    </>
  );
}
