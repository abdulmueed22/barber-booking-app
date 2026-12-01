'use client';

import { REASON_MAX, SHOP_REASON_MIN, type AdminShopDetail } from '@barber/shared';
import { Ban, CircleCheck, CircleSlash, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useShopAction, type ShopActionName } from '@/lib/queries/admin';
import { ConfirmActionDialog } from '../confirm-action-dialog';

type Config = {
  label: string;
  icon: typeof Ban;
  destructive: boolean;
  title: string;
  confirmLabel: string;
  success: string;
  needsReason: boolean;
};

const CONFIG: Record<ShopActionName, Config> = {
  approve: {
    label: 'Approve',
    icon: CircleCheck,
    destructive: false,
    title: 'Approve this shop?',
    confirmLabel: 'Approve shop',
    success: 'Shop approved. The owner was emailed.',
    needsReason: false,
  },
  reject: {
    label: 'Reject',
    icon: CircleSlash,
    destructive: true,
    title: 'Reject this shop?',
    confirmLabel: 'Reject shop',
    success: 'Shop rejected. The owner was emailed.',
    needsReason: true,
  },
  suspend: {
    label: 'Suspend',
    icon: Ban,
    destructive: true,
    title: 'Suspend this shop?',
    confirmLabel: 'Suspend shop',
    success: 'Shop suspended. The owner was emailed.',
    needsReason: true,
  },
  reactivate: {
    label: 'Reactivate',
    icon: RotateCcw,
    destructive: false,
    title: 'Reactivate this shop?',
    confirmLabel: 'Reactivate shop',
    success: 'Shop reactivated. The owner was emailed.',
    needsReason: false,
  },
};

/** The actions allowed for the shop's status (spec 9.2 transition table). A draft gets none. */
export function allowedActions(
  shop: Pick<AdminShopDetail, 'status' | 'submittedAt'>,
): ShopActionName[] {
  switch (shop.status) {
    case 'pending':
      return shop.submittedAt ? ['approve', 'reject'] : [];
    case 'approved':
      return ['suspend'];
    case 'suspended':
      return ['reactivate'];
    case 'rejected':
      return [];
  }
}

function description(action: ShopActionName, shop: AdminShopDetail): string {
  const upcoming = shop.bookingStats.upcomingActive;
  switch (action) {
    case 'approve':
      return shop.owner.isActive
        ? `${shop.name} becomes public in search and can take bookings. The owner gets an email.`
        : `${shop.name} is approved, but stays hidden until the owner's account is reactivated.`;
    case 'reject':
      return `${shop.name} stays hidden. The owner can fix it and submit it again.`;
    case 'suspend':
      return `${shop.name} disappears from search at once and takes no new bookings. ${upcoming} upcoming ${upcoming === 1 ? 'booking stays' : 'bookings stay'} active.`;
    case 'reactivate':
      return `${shop.name} becomes public again and can take new bookings.`;
  }
}

/** Action card of the shop review page (task 9.2). */
export function ShopActions({ shop }: { shop: AdminShopDetail }) {
  const [open, setOpen] = useState<ShopActionName | null>(null);
  const mutation = useShopAction(shop.id);
  const actions = allowedActions(shop);
  const config = open ? CONFIG[open] : null;

  return (
    <section
      aria-labelledby="shop-actions-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <h2 id="shop-actions-title" className="font-heading text-lg font-semibold">
        Actions
      </h2>
      {actions.length > 0 ? (
        <div className="flex flex-col gap-2">
          {actions.map((action) => {
            const { label, icon: Icon, destructive } = CONFIG[action];
            return (
              <Button
                key={action}
                type="button"
                variant={destructive ? 'outline' : 'default'}
                className={
                  destructive
                    ? 'h-11 cursor-pointer border-destructive text-destructive-text hover:bg-destructive/10 hover:text-destructive-text'
                    : 'h-11 cursor-pointer'
                }
                onClick={() => setOpen(action)}
              >
                <Icon aria-hidden="true" />
                {label}
              </Button>
            );
          })}
        </div>
      ) : shop.status === 'rejected' ? (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-muted-foreground">Waiting for the barber to resubmit.</p>
          {shop.rejectReason ? (
            <p>
              <span className="font-medium">Reason: </span>
              {shop.rejectReason}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          This shop is still a draft in the onboarding wizard. It can be reviewed once the barber
          submits it.
        </p>
      )}

      {config && open ? (
        <ConfirmActionDialog
          open
          onOpenChange={(next) => !next && setOpen(null)}
          title={config.title}
          description={description(open, shop)}
          confirmLabel={config.confirmLabel}
          destructive={config.destructive}
          successMessage={config.success}
          {...(config.needsReason
            ? {
                reason: {
                  label: 'Reason',
                  hint: 'The barber sees this reason.',
                  min: SHOP_REASON_MIN,
                  max: REASON_MAX,
                },
              }
            : {})}
          onConfirm={(reason) => mutation.mutateAsync({ action: open, reason })}
        />
      ) : null}
    </section>
  );
}
