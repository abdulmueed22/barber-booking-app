import {
  BARBER_BOOKING_ACTIONS,
  type BarberBookingAction,
  type BookingStatus,
} from '@barber/shared';
import { AppError } from '../../lib/errors';
import { canTransition } from '../availability/slot-engine';

/**
 * Pure barber action rules (spec 6 shared contracts). No database: the service loads the booking and asks here.
 * Status first (`canTransition`), then time.
 */

export const ACTION_TARGET: Record<BarberBookingAction, BookingStatus> = {
  confirm: 'confirmed',
  complete: 'completed',
  no_show: 'no_show',
  cancel: 'cancelled',
};

type ActionSubject = { status: BookingStatus; startsAt: Date };

export const invalidBookingStatus = (status: BookingStatus) =>
  new AppError(409, 'INVALID_BOOKING_STATUS', 'This booking can no longer be changed', {
    status,
  });

export const bookingNotStarted = () =>
  new AppError(
    409,
    'BOOKING_NOT_STARTED',
    'This booking has not started yet. You can mark it once it starts',
  );

export const bookingStarted = () =>
  new AppError(
    409,
    'CHANGE_WINDOW_CLOSED',
    'This booking has started. Mark it completed or no-show',
  );

/** The error an action would hit right now, or null when it is allowed. */
function actionError(b: ActionSubject, action: BarberBookingAction, now: Date): AppError | null {
  if (!canTransition(b.status, ACTION_TARGET[action])) return invalidBookingStatus(b.status);
  const started = now.getTime() >= b.startsAt.getTime();
  if ((action === 'complete' || action === 'no_show') && !started) return bookingNotStarted();
  // Rejecting a pending request is always allowed; a confirmed booking can only be cancelled before it starts.
  if (action === 'cancel' && b.status === 'confirmed' && started) return bookingStarted();
  return null;
}

/** Exactly the actions `assertBarberAction` accepts, in a fixed order. */
export function barberActions(b: ActionSubject, now: Date): BarberBookingAction[] {
  return BARBER_BOOKING_ACTIONS.filter((action) => actionError(b, action, now) === null);
}

/** Throws 409 INVALID_BOOKING_STATUS, BOOKING_NOT_STARTED or CHANGE_WINDOW_CLOSED. */
export function assertBarberAction(b: ActionSubject, action: BarberBookingAction, now: Date): void {
  const error = actionError(b, action, now);
  if (error) throw error;
}
