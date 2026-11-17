import { BOOKING_STATUS_LABELS, type BookingStatus } from '@barber/shared';

/** Human-readable booking status for badges. Always shown next to the status colour. */
export function bookingStatusLabel(status: BookingStatus): string {
  return BOOKING_STATUS_LABELS[status];
}
