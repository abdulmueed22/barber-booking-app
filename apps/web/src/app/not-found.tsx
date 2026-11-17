import { SearchX } from 'lucide-react';
import Link from 'next/link';
import { CenteredCard } from '@/components/layout/centered-page';
import { SiteHeader } from '@/components/layout/site-header';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <CenteredCard
        icon={<SearchX aria-hidden="true" className="size-12 text-muted-foreground" />}
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
      >
        <Button asChild className="w-full sm:w-auto">
          <Link href="/">Back to home</Link>
        </Button>
      </CenteredCard>
    </div>
  );
}
