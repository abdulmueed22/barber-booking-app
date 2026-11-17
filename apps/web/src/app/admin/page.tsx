import type { Metadata } from 'next';
import { ComingSoon } from '@/components/layout/coming-soon';
import { SiteHeader } from '@/components/layout/site-header';

export const metadata: Metadata = { title: 'Admin panel', robots: { index: false } };

/** Placeholder so login redirects land somewhere. Replaced in task 9.1. */
export default function AdminHomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <ComingSoon builtIn="9.1" />
    </div>
  );
}
