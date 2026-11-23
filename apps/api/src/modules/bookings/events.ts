import type { BookingDetail } from '@barber/shared';
import { logger } from '../../lib/logger';

/**
 * Booking side effects (emails, in-app notifications). Phases 5 and 6 ship a no-op; task 8.2 passes the real one
 * through `AppDeps.bookingEvents`. Called only after the transaction commits.
 */
export type BookingEvents = {
  created(booking: BookingDetail): Promise<void>;
  /** A barber confirmed a pending booking (Phase 6). */
  confirmed(booking: BookingDetail): Promise<void>;
  cancelled(booking: BookingDetail): Promise<void>;
  rescheduled(booking: BookingDetail): Promise<void>;
};

export const noopBookingEvents: BookingEvents = {
  created: () => Promise.resolve(),
  confirmed: () => Promise.resolve(),
  cancelled: () => Promise.resolve(),
  rescheduled: () => Promise.resolve(),
};

/** Runs an event and swallows its error: a failed notification never fails the request. */
export async function emitSafely(
  events: BookingEvents,
  name: keyof BookingEvents,
  booking: BookingDetail,
): Promise<void> {
  try {
    await events[name](booking);
  } catch (error) {
    logger.error(
      {
        bookingId: booking.id,
        event: name,
        err: error instanceof Error ? error.name : typeof error,
      },
      'booking_event_failed',
    );
  }
}
