import type { Metadata } from 'next';
import { ComingSoon } from '@/components/layout/coming-soon';
import { SiteHeader } from '@/components/layout/site-header';

export const metadata: Metadata = { title: 'Book', robots: { index: false } };

/** Placeholder so "Book now" has a target. The booking flow replaces it in task 5.4. */
export default function BookPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <ComingSoon builtIn="5.4" />
    </div>
  );
}
