'use client';

import { REASON_MAX, type AdminUserDetail } from '@barber/shared';
import { RotateCcw, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/queries/auth';
import { useSetUserStatus } from '@/lib/queries/admin';
import { ConfirmActionDialog } from '../confirm-action-dialog';

function upcomingNote(user: AdminUserDetail): string {
  const n = user.role === 'barber' ? user.stats.shopBookingsUpcoming : user.stats.bookingsUpcoming;
  if (n === 0) return 'They have no upcoming bookings.';
  return `${n} upcoming ${n === 1 ? 'booking stays' : 'bookings stay'} active.`;
}

/** Deactivate or reactivate an account (task 9.3). Hidden on the signed-in admin's own page. */
export function UserStatusAction({ user }: { user: AdminUserDetail }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const mutation = useSetUserStatus(user.id);

  if (me.data?.id === user.id) {
    return <p className="text-sm text-muted-foreground">You cannot deactivate your own account.</p>;
  }

  const deactivate = user.isActive;
  return (
    <>
      <Button
        type="button"
        variant={deactivate ? 'outline' : 'default'}
        className={
          deactivate
            ? 'h-11 cursor-pointer border-destructive text-destructive-text hover:bg-destructive/10 hover:text-destructive-text'
            : 'h-11 cursor-pointer'
        }
        onClick={() => setOpen(true)}
      >
        {deactivate ? <ShieldOff aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
        {deactivate ? 'Deactivate account' : 'Reactivate account'}
      </Button>
      {open ? (
        <ConfirmActionDialog
          open
          onOpenChange={setOpen}
          title={deactivate ? `Deactivate ${user.name}?` : `Reactivate ${user.name}?`}
          description={
            deactivate
              ? `They are logged out everywhere and cannot log in.${user.role === 'barber' ? ' Their shop is hidden from customers.' : ''} ${upcomingNote(user)}`
              : 'They can log in again right away.'
          }
          confirmLabel={deactivate ? 'Deactivate' : 'Reactivate'}
          destructive={deactivate}
          successMessage={deactivate ? 'Account deactivated' : 'Account reactivated'}
          {...(deactivate
            ? {
                reason: {
                  label: 'Reason',
                  hint: 'Kept in the activity log. The user does not see it.',
                  min: 3,
                  max: REASON_MAX,
                },
              }
            : {})}
          onConfirm={(reason) => mutation.mutateAsync({ isActive: !deactivate, reason })}
        />
      ) : null}
    </>
  );
}
