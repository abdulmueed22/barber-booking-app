import { CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { StickyBarMarker } from '@/components/chat/sticky-bar-marker';
import { formatPrice } from '@/lib/format';

const bookButton =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand px-6 font-semibold text-brand-foreground shadow-sm transition-colors duration-200 hover:bg-brand/90 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none';

/** Desktop aside card. */
export function BookNowCard({ slug, minPrice }: { slug: string; minPrice: number | null }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm">
      <p className="font-heading text-lg font-semibold">Book an appointment</p>
      {minPrice !== null && (
        <p className="text-sm text-muted-foreground tabular-nums">
          Services from {formatPrice(minPrice)}
        </p>
      )}
      <Link href={`/book/${slug}`} className={bookButton}>
        <CalendarPlus aria-hidden="true" className="size-5" />
        Book now
      </Link>
    </div>
  );
}

/** Fixed bottom bar below 1024 px. The page adds matching bottom padding so nothing is covered. */
export function BookNowBar({ slug, minPrice }: { slug: string; minPrice: number | null }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card shadow-md lg:hidden">
      <StickyBarMarker />
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {minPrice !== null ? (
          <p className="text-sm tabular-nums">
            From <span className="font-semibold">{formatPrice(minPrice)}</span>
          </p>
        ) : (
          <span />
        )}
        <Link href={`/book/${slug}`} className={bookButton}>
          Book now
        </Link>
      </div>
    </div>
  );
}
