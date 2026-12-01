'use client';

import type { BarberBooking, BarberBookingAction } from '@barber/shared';
import { CheckCheck, CircleCheck, Loader2, UserX, XCircle } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { bookingStatusLabel } from '@/lib/booking-status';
import { apiErrorMessage } from '@/lib/form-errors';
import {
  ACTION_SUCCESS,
  useActionPending,
  useBarberBookingAction,
} from '@/lib/queries/barber-bookings';
import { cn } from '@/lib/utils';
import { BarberCancelDialog } from './barber-cancel-dialog';
import { NoShowDialog } from './no-show-dialog';

/** Toast text for a refused action. A 409 status clash means someone else changed the booking first. */
export function actionErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'INVALID_BOOKING_STATUS') {
    return 'This booking was changed elsewhere. Showing the latest.';
  }
  return apiErrorMessage(error, 'We could not update this booking. Please try again.');
}

/** Runs an action optimistically and toasts the result (spec 6.2 behaviour 1). */
export function useRunAction() {
  const mutation = useBarberBookingAction();
  return (booking: BarberBooking, action: BarberBookingAction, reason?: string) =>
    mutation.mutate(
      { booking, action, ...(reason ? { reason } : {}) },
      {
        onSuccess: () => toast.success(ACTION_SUCCESS[action]),
        onError: (error) => toast.error(actionErrorMessage(error)),
      },
    );
}

const button = 'h-11 cursor-pointer';

/**
 * Only the actions the API allows for this booking (`booking.actions`). No-show and cancel ask first;
 * confirm and complete run on one click (spec 6 §6 Q7).
 */
export function BookingActionButtons({
  booking,
  customerLabel,
  timeLabel,
  limit,
  className,
}: {
  booking: BarberBooking;
  /** "Ali Khan" or "Walk-in", for the dialogs. */
  customerLabel: string;
  /** Date and time in the shop zone, for the dialogs. */
  timeLabel: string;
  /** Show only the first N actions (cards on small screens). */
  limit?: number;
  className?: string;
}) {
  const run = useRunAction();
  const pending = useActionPending(booking.id);
  const [dialog, setDialog] = useState<'cancel' | 'no_show' | null>(null);
  const actions = limit === undefined ? booking.actions : booking.actions.slice(0, limit);

  if (booking.actions.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        {pending ? (
          <span className="inline-flex items-center gap-2">
            <Loader2
              aria-hidden="true"
              className="size-4 animate-spin motion-reduce:animate-none"
            />
            Saving…
          </span>
        ) : (
          `${bookingStatusLabel(booking.status)}. No more changes.`
        )}
      </p>
    );
  }

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {actions.includes('confirm') && (
        <Button
          type="button"
          className={button}
          disabled={pending}
          onClick={() => run(booking, 'confirm')}
        >
          <CircleCheck aria-hidden="true" />
          Confirm
        </Button>
      )}
      {actions.includes('complete') && (
        <Button
          type="button"
          className={cn(button, 'bg-success text-success-foreground hover:bg-success/90')}
          disabled={pending}
          onClick={() => run(booking, 'complete')}
        >
          <CheckCheck aria-hidden="true" />
          Mark completed
        </Button>
      )}
      {actions.includes('no_show') && (
        <Button
          type="button"
          variant="outline"
          className={cn(button, 'text-destructive-text hover:text-destructive-text')}
          disabled={pending}
          onClick={() => setDialog('no_show')}
        >
          <UserX aria-hidden="true" />
          No-show
        </Button>
      )}
      {actions.includes('cancel') && (
        <Button
          type="button"
          variant="outline"
          className={cn(button, 'text-destructive-text hover:text-destructive-text')}
          disabled={pending}
          onClick={() => setDialog('cancel')}
        >
          <XCircle aria-hidden="true" />
          Cancel booking
        </Button>
      )}
      <NoShowDialog
        open={dialog === 'no_show'}
        onOpenChange={(open) => setDialog(open ? 'no_show' : null)}
        description={`${customerLabel}, ${timeLabel}`}
        onConfirm={() => {
          setDialog(null);
          run(booking, 'no_show');
        }}
      />
      <BarberCancelDialog
        open={dialog === 'cancel'}
        onOpenChange={(open) => setDialog(open ? 'cancel' : null)}
        description={`${customerLabel}, ${timeLabel}`}
        onConfirm={(reason) => {
          setDialog(null);
          run(booking, 'cancel', reason);
        }}
      />
    </div>
  );
}
