'use client';

import { Menu } from 'lucide-react';
import { Suspense, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { SkipLink } from '@/components/layout/skip-link';
import { AdminSidebar } from './admin-sidebar';

function MobileTopBar() {
  const { toggleSidebar } = useSidebar();
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-primary px-4 text-primary-foreground lg:hidden">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Open menu"
        onClick={toggleSidebar}
        className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-ring/70"
      >
        <Menu aria-hidden="true" />
      </Button>
      <p className="truncate font-heading text-lg font-semibold">Admin panel</p>
    </div>
  );
}

/** Layout of every admin page (task 9.1). `proxy.ts` sends non-admins to /403; the API is the real gate. */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <SkipLink />
      {/* The sidebar reads the pathname, which is runtime data: it streams in after the prerendered shell. */}
      <Suspense fallback={<Skeleton className="hidden w-64 shrink-0 rounded-none lg:block" />}>
        <AdminSidebar />
      </Suspense>
      <SidebarInset className="min-w-0 bg-background">
        <MobileTopBar />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 outline-none sm:px-6 lg:py-10"
        >
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
