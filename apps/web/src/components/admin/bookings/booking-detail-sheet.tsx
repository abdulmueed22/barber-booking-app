'use client';

import type { AdminBookingItem } from '@barber/shared';
import { BookingStatusBadge } from '@/components/booking/booking-status-badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { adminDateTime } from '@/lib/admin-format';
import { formatDuration, formatPrice } from '@/lib/format';
import { bookingCustomer, bookingWhen, zoneHint } from './admin-booking-format';

const ACTOR: Record<string, string> = {
  customer: 'the customer',
  barber: 'the barber',
  admin: 'an admin',
  system: 'the system',
};

/** All fields of one booking (task 9.6). Right sheet on desktop, bottom sheet on phones. */
export function BookingDetailSheet({
  booking,
  onOpenChange,
}: {
  booking: AdminBookingItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  return (
    <Sheet open={booking !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
      >
        {booking ? (
          <>
            <SheetHeader>
              <SheetTitle className="font-heading text-xl">{booking.shop.name}</SheetTitle>
              <SheetDescription>
                {bookingWhen(booking)}
                {zoneHint(booking) ? ` (${zoneHint(booking)})` : ''}
              </SheetDescription>
            </SheetHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 px-4 pb-6 text-sm">
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                <BookingStatusBadge status={booking.status} />
              </dd>
              <dt className="text-muted-foreground">Customer</dt>
              <dd className="break-words">
                {bookingCustomer(booking)}
                {booking.customer ? (
                  <span className="block text-muted-foreground">
                    {booking.customer.email}
                    {booking.customer.phone ? ` · ${booking.customer.phone}` : ''}
                  </span>
                ) : null}
              </dd>
              <dt className="text-muted-foreground">Barber</dt>
              <dd>{booking.staff.name}</dd>
              <dt className="text-muted-foreground">Services</dt>
              <dd>
                <ul className="flex flex-col gap-1">
                  {booking.services.map((s, i) => (
                    <li key={`${s.name}-${i}`} className="flex justify-between gap-2 tabular-nums">
                      <span>
                        {s.name} · {formatDuration(s.durationMin)}
                      </span>
                      <span>{formatPrice(s.price)}</span>
                    </li>
                  ))}
                </ul>
              </dd>
              <dt className="text-muted-foreground">Total</dt>
              <dd className="font-semibold tabular-nums">{formatPrice(booking.totalPrice)}</dd>
              {booking.note ? (
                <>
                  <dt className="text-muted-foreground">Note</dt>
                  <dd className="break-words whitespace-pre-line">{booking.note}</dd>
                </>
              ) : null}
              {booking.status === 'cancelled' ? (
                <>
                  <dt className="text-muted-foreground">Cancelled</dt>
                  <dd className="break-words">
                    By {ACTOR[booking.cancelledBy ?? ''] ?? 'someone'}
                    {booking.cancelReason ? ` · ${booking.cancelReason}` : ''}
                  </dd>
                </>
              ) : null}
              <dt className="text-muted-foreground">Booked</dt>
              <dd className="tabular-nums">{adminDateTime(booking.createdAt)}</dd>
            </dl>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
