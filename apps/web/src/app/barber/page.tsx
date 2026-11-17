import type { Metadata } from 'next';
import { ComingSoon } from '@/components/layout/coming-soon';
import { SiteHeader } from '@/components/layout/site-header';

export const metadata: Metadata = { title: 'Barber dashboard', robots: { index: false } };

/** Placeholder so login redirects land somewhere. Replaced in task 3.9 and 6.5. */
export default function BarberHomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <ComingSoon builtIn="3.9 and 6.5" />
    </div>
  );
}
