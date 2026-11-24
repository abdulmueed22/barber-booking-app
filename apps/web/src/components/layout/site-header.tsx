import { Search } from 'lucide-react';
import Link from 'next/link';
import { VerifyEmailBanner } from '@/components/auth/verify-email-banner';
import { UserMenu } from '@/components/layout/user-menu';

/** Public site header: charcoal bar, wordmark left, search link and account controls right. */
export function SiteHeader() {
  return (
    <>
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            className="cursor-pointer rounded-sm font-heading text-lg font-semibold tracking-tight whitespace-nowrap transition-opacity duration-200 hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none sm:text-2xl"
          >
            Barber Booking
          </Link>
          <div className="flex items-center gap-1 sm:gap-4">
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
            <UserMenu />
          </div>
        </div>
      </header>
      {/* Task 2.6: unverified users see this under the header on every public, customer and auth page. */}
      <VerifyEmailBanner />
    </>
  );
}
