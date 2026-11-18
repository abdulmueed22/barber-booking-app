'use client';

import { AlertCircle } from 'lucide-react';
import { CenteredCard } from '@/components/layout/centered-page';
import { Button } from '@/components/ui/button';

export default function ShopError({ reset }: { error: Error; reset: () => void }) {
  return (
    <CenteredCard
      icon={<AlertCircle aria-hidden="true" className="size-12 text-destructive" />}
      title="We couldn't load this shop."
      description="Check your connection and try again."
    >
      <Button className="h-11 w-full cursor-pointer sm:w-auto" onClick={reset}>
        Try again
      </Button>
    </CenteredCard>
  );
}
