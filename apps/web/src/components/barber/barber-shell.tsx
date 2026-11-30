'use client';

import type { MyShop } from '@barber/shared';
import { Menu } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { VerifyEmailBanner } from '@/components/auth/verify-email-banner';
import { NotificationBell } from '@/components/layout/notification-bell';
import { SkipLink } from '@/components/layout/skip-link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { useMyShop } from '@/lib/queries/barber';
import { BarberSidebar } from './barber-sidebar';
import { ShopStatusBanner } from './shop-status-banner';

const ShopContext = createContext<MyShop | null>(null);

/** The barber's shop inside the dashboard layout. The shell only renders pages once it is loaded. */
export function useShop(): MyShop {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error('useShop must be used inside <BarberShell>');
  return shop;
}

function MobileTopBar({ name }: { name: string }) {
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
      <p className="min-w-0 flex-1 truncate font-heading text-lg font-semibold">{name}</p>
      <NotificationBell triggerClassName="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-ring/70" />
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div role="status" aria-label="Loading your dashboard" className="flex min-h-dvh">
      <Skeleton className="hidden w-64 rounded-none lg:block" />
      <div className="flex flex-1 flex-col gap-6 p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}

/**
 * Layout of the barber dashboard (task 3.9). Client-side, because server-side apiFetch does not
 * forward the browser's cookies. No shop, or a draft that was never submitted → the onboarding wizard.
 */
export function BarberShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const shopQuery = useMyShop();
  const shop = shopQuery.data;
  const needsOnboarding = shopQuery.isSuccess && !shop?.submittedAt;

  useEffect(() => {
    if (needsOnboarding) router.replace('/barber/onboarding');
  }, [needsOnboarding, router]);

  if (shopQuery.isError) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-4">
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Your dashboard could not be loaded.
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void shopQuery.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }
  if (!shop || needsOnboarding) return <ShellSkeleton />;

  return (
    <ShopContext.Provider value={shop}>
      <SidebarProvider>
        <SkipLink />
        <BarberSidebar shop={shop} />
        <SidebarInset className="min-w-0 bg-background">
          <MobileTopBar name={shop.name} />
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 outline-none sm:px-6 lg:py-10"
          >
            <VerifyEmailBanner variant="inline" />
            <ShopStatusBanner shop={shop} />
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </ShopContext.Provider>
  );
}

/** Page title and intro, in the same style on every barber page. */
export function BarberPageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
      {description ? <p className="text-muted-foreground">{description}</p> : null}
    </div>
  );
}
