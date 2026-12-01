'use client';

import { AlertCircle } from 'lucide-react';
import { CenteredCard } from '@/components/layout/centered-page';
import { Button } from '@/components/ui/button';

export default function ShopError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <CenteredCard
      icon={<AlertCircle aria-hidden="true" className="size-12 text-destructive-text" />}
      title="We couldn't load this shop."
      description="Check your connection and try again."
    >
      <Button className="h-11 w-full cursor-pointer sm:w-auto" onClick={() => retry()}>
        Try again
      </Button>
    </CenteredCard>
  );
}
