import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/layout/site-header';

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader />
      {children}
    </div>
  );
}
