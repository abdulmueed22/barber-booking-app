import Link from 'next/link';
import { UserMenu } from '@/components/layout/user-menu';

/** Public site header: charcoal bar, wordmark left, account controls right. */
export function SiteHeader() {
  return (
    <header className="bg-primary text-primary-foreground">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link
          href="/"
          className="cursor-pointer rounded-sm font-heading text-xl font-semibold tracking-tight transition-opacity duration-200 hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none sm:text-2xl"
        >
          Barber Booking
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/shops"
            className="inline-flex min-h-11 cursor-pointer items-center rounded-sm px-2 text-sm font-medium transition-opacity duration-200 hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:outline-none sm:text-base"
          >
            Find a barber
          </Link>
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
