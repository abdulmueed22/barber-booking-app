'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useShop } from '../barber-shell';
import { WalkInDialog } from './walk-in-dialog';

const brandButton = 'h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90';

/** "Add walk-in" with its dialog. Disabled, with a reason, until the shop is approved (spec 6.4). */
export function WalkInButton() {
  const shop = useShop();
  const [open, setOpen] = useState(false);

  if (shop.status !== 'approved') {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            {/* A disabled button gets no pointer or focus events, so the wrapper carries the tooltip. */}
            <span tabIndex={0} className="inline-flex w-fit rounded-lg">
              <Button type="button" disabled className={brandButton}>
                <Plus aria-hidden="true" />
                Add walk-in
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Available once your shop is approved</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <>
      <Button type="button" className={brandButton} onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Add walk-in
      </Button>
      <WalkInDialog open={open} onOpenChange={setOpen} timezone={shop.timezone} />
    </>
  );
}
