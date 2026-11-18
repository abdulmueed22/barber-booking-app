import { Store } from 'lucide-react';
import Link from 'next/link';
import { CenteredCard } from '@/components/layout/centered-page';
import { Button } from '@/components/ui/button';

export default function ShopNotFound() {
  return (
    <CenteredCard
      icon={<Store aria-hidden="true" className="size-12 text-muted-foreground" />}
      title="This shop isn't available"
      description="It may have moved, or it is not open for bookings yet."
    >
      <Button asChild className="h-11 w-full cursor-pointer sm:w-auto">
        <Link href="/shops">Browse shops</Link>
      </Button>
    </CenteredCard>
  );
}
