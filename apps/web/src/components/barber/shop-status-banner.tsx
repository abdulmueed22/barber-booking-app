'use client';

import type { MyShop, ShopRequiredItem } from '@barber/shared';
import { Ban, CircleAlert, Hourglass, Loader2, Send, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { apiErrorMessage } from '@/lib/form-errors';
import { useSubmitShop } from '@/lib/queries/barber';
import { cn } from '@/lib/utils';

/** Where each missing item is fixed in the dashboard (the wizard is only for first setup). */
const FIX_LINKS: Record<ShopRequiredItem, { href: string; label: string }> = {
  phone: { href: '/barber/shop', label: 'Add a shop phone number' },
  address: { href: '/barber/shop', label: 'Add the street address' },
  city: { href: '/barber/shop', label: 'Add the city' },
  location: { href: '/barber/shop', label: 'Set the location on the map' },
  hours: { href: '/barber/hours', label: 'Open on at least one day' },
  services: { href: '/barber/services', label: 'Add a visible service that a barber offers' },
};

function Banner({
  tone,
  icon: Icon,
  children,
}: {
  tone: 'warning' | 'destructive';
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col gap-3 rounded-xl px-4 py-3 shadow-sm sm:flex-row sm:items-start',
        tone === 'warning' ? 'bg-warning text-warning-foreground' : 'bg-destructive text-white',
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">{children}</div>
    </div>
  );
}

function Resubmit() {
  const submit = useSubmitShop();
  const [missing, setMissing] = useState<ShopRequiredItem[] | null>(null);

  async function onResubmit() {
    setMissing(null);
    try {
      await submit.mutateAsync();
      toast.success('Shop submitted for approval');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SHOP_INCOMPLETE') {
        setMissing((error.details as { missing?: ShopRequiredItem[] } | undefined)?.missing ?? []);
      } else {
        toast.error(apiErrorMessage(error));
      }
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="w-fit bg-white text-foreground hover:bg-white/90"
        disabled={submit.isPending}
        aria-busy={submit.isPending}
        onClick={() => void onResubmit()}
      >
        {submit.isPending ? (
          <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        ) : (
          <Send aria-hidden="true" />
        )}
        Resubmit for approval
      </Button>
      {missing ? (
        <div role="alert" className="flex flex-col gap-1">
          <p className="font-medium">Finish these first:</p>
          <ul className="flex flex-col gap-1">
            {missing.map((item) => (
              <li key={item}>
                <Link
                  href={FIX_LINKS[item].href}
                  className="cursor-pointer rounded-sm underline underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-white/70 focus-visible:outline-none"
                >
                  {FIX_LINKS[item].label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

/**
 * Shop status above every barber page. Always icon + text, never colour alone (CLAUDE.md §5).
 * Approved shops and drafts (the shell sends those to the wizard) show nothing.
 */
export function ShopStatusBanner({ shop }: { shop: MyShop }) {
  if (shop.status === 'pending' && shop.submittedAt) {
    return (
      <Banner tone="warning" icon={Hourglass}>
        <p>Your shop is waiting for approval. Customers can&apos;t see it yet.</p>
      </Banner>
    );
  }
  if (shop.status === 'rejected') {
    return (
      <Banner tone="destructive" icon={CircleAlert}>
        <p>
          Your shop was not approved
          {shop.rejectReason ? (
            <>
              : <span className="font-medium">{shop.rejectReason}</span>
            </>
          ) : null}
          . Fix the details and resubmit.
        </p>
        <Resubmit />
      </Banner>
    );
  }
  if (shop.status === 'suspended') {
    return (
      <Banner tone="destructive" icon={Ban}>
        <p>Your shop is suspended. Contact support.</p>
      </Banner>
    );
  }
  return null;
}
