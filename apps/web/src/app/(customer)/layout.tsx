import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/site-header';

/** Customer area (`/account/*`, `/book/*`): one header for every page, its loading state and error boundary. */
export default function CustomerLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
