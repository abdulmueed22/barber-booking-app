import { BOOKING_STATUS_LABELS, type BookingStatus } from '@barber/shared';

/** Human-readable booking status for badges. Always shown next to the status colour. */
export function bookingStatusLabel(status: BookingStatus): string {
  return BOOKING_STATUS_LABELS[status];
}

/** Token classes for status badges (CLAUDE.md §5 booking-status colours, white text in both modes). */
const STATUS_TONES: Record<BookingStatus, string> = {
  pending: 'bg-warning text-warning-foreground',
  confirmed: 'bg-info text-info-foreground',
  completed: 'bg-success text-success-foreground',
  cancelled: 'bg-cancelled text-cancelled-foreground',
  no_show: 'bg-destructive text-white',
};

export function bookingStatusTone(status: BookingStatus): string {
  return STATUS_TONES[status];
}

/**
 * Upcoming = still active and not started yet. A booking that started but is still pending/confirmed
 * (the barber has not completed it, Phase 6) is past: it gets Book again, not change actions.
 */
export function isUpcoming(
  booking: { status: BookingStatus; startsAt: string },
  now: number = Date.now(),
): boolean {
  return (
    (booking.status === 'pending' || booking.status === 'confirmed') &&
    Date.parse(booking.startsAt) >= now
  );
}
