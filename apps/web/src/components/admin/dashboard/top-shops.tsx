import type { AdminStats } from '@barber/shared';
import { Trophy } from 'lucide-react';
import Link from 'next/link';
import { RatingStars } from '@/components/shop/rating-stars';

/** Best-rated public shops (task 9.5). */
export function TopShops({ shops }: { shops: AdminStats['topShops'] }) {
  return (
    <section
      aria-labelledby="top-shops-title"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <h2
        id="top-shops-title"
        className="flex items-center gap-2 font-heading text-lg font-semibold"
      >
        <Trophy aria-hidden="true" className="size-5 text-muted-foreground" />
        Top shops
      </h2>
      {shops.length === 0 ? (
        <p className="text-sm text-muted-foreground">No rated shops yet</p>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {shops.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold tabular-nums"
              >
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <Link
                  href={`/admin/shops/${s.id}`}
                  className="w-fit cursor-pointer truncate font-medium underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {s.name}
                </Link>
                <span className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                  {s.city ? <span>{s.city}</span> : null}
                  <RatingStars avg={s.avgRating} count={s.reviewCount} />
                </span>
              </div>
              <span className="text-right text-sm text-muted-foreground tabular-nums">
                <span className="block text-base font-semibold text-foreground">
                  {s.bookingsThisMonth}
                </span>
                this month
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
