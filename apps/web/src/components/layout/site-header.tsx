import { Search } from 'lucide-react';
import Link from 'next/link';
import { VerifyEmailBanner } from '@/components/auth/verify-email-banner';
import { LogoMark } from '@/components/layout/logo-mark';
import { NotificationBell } from '@/components/layout/notification-bell';
import { SkipLink } from '@/components/layout/skip-link';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { UserMenu } from '@/components/layout/user-menu';

/** Public site header: charcoal bar, wordmark left, search link and account controls right. */
export function SiteHeader() {
  return (
    <>
      <SkipLink />
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4">
          <Link
            href="/"
            className="inline-flex cursor-pointer items-center gap-2 rounded-sm font-heading text-base font-semibold tracking-tight whitespace-nowrap transition-opacity duration-200 hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none sm:gap-3 sm:text-2xl"
          >
            <LogoMark size={40} priority className="size-7 sm:size-10" />
            Barber Booking
          </Link>
          <div className="flex items-center gap-0.5 sm:gap-4">
            {/* Icon only below 640 px, so the bar never wraps at 360 px. */}
            <Link
              href="/shops"
              aria-label="Find a barber"
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-sm px-2 text-sm font-medium transition-opacity duration-200 hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none sm:text-base"
            >
              <Search aria-hidden="true" className="size-5 sm:hidden" />
              <span aria-hidden="true" className="hidden sm:inline">
                Find a barber
              </span>
            </Link>
            {/* From 640 px only: at 360 px the guest buttons need the room. Below, the account menu and the
                footer carry the switch. */}
            <ThemeToggle className="hidden text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-ring/70 sm:inline-flex" />
            {/* Logged-in users only; between the search icon and the avatar, no wrap at 360 px. */}
            <NotificationBell triggerClassName="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-ring/70" />
            <UserMenu />
          </div>
        </div>
      </header>
      {/* Task 2.6: unverified users see this under the header on every public, customer and auth page. */}
      <VerifyEmailBanner />
    </>
  );
}
