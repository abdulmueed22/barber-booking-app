'use client';

import type { BarberBooking } from '@barber/shared';
import { Footprints } from 'lucide-react';
import { BookingStatusBadge } from '@/components/booking/booking-status-badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  customerLabel,
  dayAndTime,
  dayLabel,
  serviceNames,
  timeRange,
} from '@/lib/barber-booking-format';
import { formatPrice } from '@/lib/format';
import { BookingActionButtons } from './booking-action-buttons';
import { BookingRowActions } from './booking-row-actions';

/** ≥ 768 px: a semantic table inside a card that scrolls sideways on its own (spec 6.3). */
export function BookingsTable({
  bookings,
  timezone,
  onOpen,
}: {
  bookings: BarberBooking[];
  timezone: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date &amp; time</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Services</TableHead>
            <TableHead>Barber</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bookings.map((b) => (
            <TableRow key={b.id} className="transition-colors duration-150 hover:bg-accent">
              <TableCell className="tabular-nums">
                <span className="flex flex-col">
                  <span className="font-medium">{dayLabel(b.startsAt, timezone)}</span>
                  <span className="text-muted-foreground">{timeRange(b, timezone)}</span>
                </span>
              </TableCell>
              <TableCell>
                {b.customer ? (
                  <span className="flex flex-col">
                    <span className="font-medium">{b.customer.name}</span>
                    {b.customer.phone && (
                      <span className="text-muted-foreground tabular-nums">{b.customer.phone}</span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Footprints aria-hidden="true" className="size-4" />
                    {customerLabel(b)}
                  </span>
                )}
              </TableCell>
              <TableCell className="max-w-48">
                <span className="block truncate" title={serviceNames(b)}>
                  {serviceNames(b)}
                </span>
              </TableCell>
              <TableCell>{b.staff.name}</TableCell>
              <TableCell className="text-right tabular-nums">{formatPrice(b.totalPrice)}</TableCell>
              <TableCell>
                <BookingStatusBadge status={b.status} />
              </TableCell>
              <TableCell className="text-right">
                <BookingRowActions booking={b} timezone={timezone} onOpen={onOpen} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** < 768 px: one card per booking with Details and the first allowed action. */
export function BookingListCard({
  booking,
  timezone,
  onOpen,
}: {
  booking: BarberBooking;
  timezone: string;
  onOpen: (id: string) => void;
}) {
  const who = customerLabel(booking);
  return (
    <article className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-medium tabular-nums">{dayLabel(booking.startsAt, timezone)}</span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {timeRange(booking, timezone)}
          </span>
        </div>
        <BookingStatusBadge status={booking.status} />
      </div>
      <p className="flex items-center gap-1.5 font-semibold">
        {booking.isWalkIn && <Footprints aria-hidden="true" className="size-4" />}
        {who}
      </p>
      <p className="text-sm text-muted-foreground">
        {serviceNames(booking)} · {booking.staff.name} ·{' '}
        <span className="tabular-nums">{formatPrice(booking.totalPrice)}</span>
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          className="h-11 cursor-pointer"
          onClick={() => onOpen(booking.id)}
        >
          Details
        </Button>
        {booking.actions.length > 0 && (
          <BookingActionButtons
            booking={booking}
            customerLabel={who}
            timeLabel={dayAndTime(booking.startsAt, timezone)}
            limit={1}
          />
        )}
      </div>
    </article>
  );
}
