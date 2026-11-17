import type { Metadata } from 'next';
import { ComingSoon } from '@/components/layout/coming-soon';
import { SiteHeader } from '@/components/layout/site-header';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };

/** Placeholder so login redirects land somewhere. Replaced in task 5.6. */
export default function AccountPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <ComingSoon builtIn="5.6" />
    </div>
  );
}
