import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CenteredCard } from '@/components/layout/centered-page';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <div id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <CenteredCard
          icon={<SearchX aria-hidden="true" className="size-12 text-muted-foreground" />}
          title="Page not found"
          description="The page you are looking for does not exist or has moved."
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="h-11 w-full sm:w-auto">
              <Link href="/">Back to home</Link>
            </Button>
            <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
              <Link href="/shops">Find a barber</Link>
            </Button>
          </div>
        </CenteredCard>
      </div>
      <SiteFooter />
    </div>
  );
}
