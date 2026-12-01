'use client';

import type { BookingSummary } from '@barber/shared';
import { CalendarClock, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CancelBookingDialog } from './cancel-booking-dialog';
import { RescheduleDialog } from './reschedule-dialog';

/**
 * Reschedule and Cancel for an active booking, shown only when the API says the change is still allowed
 * (`canReschedule` / `canCancel`). Otherwise a muted note explains why (FR-BOOK-06).
 */
export function BookingChangeActions({ booking }: { booking: BookingSummary }) {
  const [rescheduling, setRescheduling] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const active = booking.status === 'pending' || booking.status === 'confirmed';
  if (!active) return null;

  if (!booking.canCancel && !booking.canReschedule) {
    return <p className="text-sm text-muted-foreground">Changes close 2 hours before the start.</p>;
  }

  return (
    <>
      {booking.canReschedule && (
        <Button
          type="button"
          variant="outline"
          className="h-11 cursor-pointer"
          onClick={() => setRescheduling(true)}
        >
          <CalendarClock aria-hidden="true" />
          Reschedule
        </Button>
      )}
      {booking.canCancel && (
        <Button
          type="button"
          variant="outline"
          className="h-11 cursor-pointer text-destructive-text hover:text-destructive-text"
          onClick={() => setCancelling(true)}
        >
          <XCircle aria-hidden="true" />
          Cancel
        </Button>
      )}
      <RescheduleDialog booking={booking} open={rescheduling} onOpenChange={setRescheduling} />
      <CancelBookingDialog booking={booking} open={cancelling} onOpenChange={setCancelling} />
    </>
  );
}
