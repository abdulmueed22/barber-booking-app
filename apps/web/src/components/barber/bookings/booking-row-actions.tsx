'use client';

import type { BarberBooking } from '@barber/shared';
import { CheckCheck, CircleCheck, Eye, MoreHorizontal, UserX, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { customerLabel, dayAndTime } from '@/lib/barber-booking-format';
import { useActionPending } from '@/lib/queries/barber-bookings';
import { BarberCancelDialog } from './barber-cancel-dialog';
import { useRunAction } from './booking-action-buttons';
import { NoShowDialog } from './no-show-dialog';

/** The actions cell of a bookings table row: View details plus the allowed actions (spec 6.3). */
export function BookingRowActions({
  booking,
  timezone,
  onOpen,
}: {
  booking: BarberBooking;
  timezone: string;
  onOpen: (id: string) => void;
}) {
  const run = useRunAction();
  const pending = useActionPending(booking.id);
  const [dialog, setDialog] = useState<'cancel' | 'no_show' | null>(null);
  const who = customerLabel(booking);
  const when = dayAndTime(booking.startsAt, timezone);
  const { actions } = booking;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 cursor-pointer"
            aria-label={`Actions for ${who}, ${when}`}
            disabled={pending}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem className="min-h-11 cursor-pointer" onSelect={() => onOpen(booking.id)}>
            <Eye aria-hidden="true" />
            View details
          </DropdownMenuItem>
          {actions.length > 0 && <DropdownMenuSeparator />}
          {actions.includes('confirm') && (
            <DropdownMenuItem
              className="min-h-11 cursor-pointer"
              onSelect={() => run(booking, 'confirm')}
            >
              <CircleCheck aria-hidden="true" />
              Confirm
            </DropdownMenuItem>
          )}
          {actions.includes('complete') && (
            <DropdownMenuItem
              className="min-h-11 cursor-pointer"
              onSelect={() => run(booking, 'complete')}
            >
              <CheckCheck aria-hidden="true" />
              Mark completed
            </DropdownMenuItem>
          )}
          {actions.includes('no_show') && (
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11 cursor-pointer"
              onSelect={() => setDialog('no_show')}
            >
              <UserX aria-hidden="true" />
              No-show
            </DropdownMenuItem>
          )}
          {actions.includes('cancel') && (
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11 cursor-pointer"
              onSelect={() => setDialog('cancel')}
            >
              <XCircle aria-hidden="true" />
              Cancel booking
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <NoShowDialog
        open={dialog === 'no_show'}
        onOpenChange={(open) => setDialog(open ? 'no_show' : null)}
        description={`${who}, ${when}`}
        onConfirm={() => {
          setDialog(null);
          run(booking, 'no_show');
        }}
      />
      <BarberCancelDialog
        open={dialog === 'cancel'}
        onOpenChange={(open) => setDialog(open ? 'cancel' : null)}
        description={`${who}, ${when}`}
        onConfirm={(reason) => {
          setDialog(null);
          run(booking, 'cancel', reason);
        }}
      />
    </>
  );
}
