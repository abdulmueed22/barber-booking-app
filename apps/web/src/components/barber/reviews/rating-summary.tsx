import type { BarberReviewsSummary } from '@barber/shared';
import { MessageSquareDashed, Star } from 'lucide-react';

/** Average, count, a 5-row distribution and the unreplied count (spec 7.3). Each bar has a text label. */
export function RatingSummary({ summary }: { summary: BarberReviewsSummary }) {
  const max = Math.max(1, ...Object.values(summary.distribution));
  return (
    <section
      aria-label="Rating summary"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center gap-3">
        <Star aria-hidden="true" className="size-8 fill-brand text-brand" />
        <div>
          <p className="text-3xl font-semibold tabular-nums">
            {summary.count > 0 ? summary.average.toFixed(1) : '–'}
          </p>
          <p className="text-sm text-muted-foreground">
            from {summary.count} {summary.count === 1 ? 'review' : 'reviews'}
          </p>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {([5, 4, 3, 2, 1] as const).map((stars) => {
          const n = summary.distribution[stars];
          const label = `${stars} ${stars === 1 ? 'star' : 'stars'}`;
          return (
            <li key={stars} className="flex items-center gap-3 text-sm">
              <span className="w-14 shrink-0 text-muted-foreground">{label}</span>
              <span
                role="img"
                aria-label={`${label}: ${n} ${n === 1 ? 'review' : 'reviews'}`}
                className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
              >
                <span
                  className="block h-full rounded-full bg-brand"
                  style={{ width: `${(n / max) * 100}%` }}
                />
              </span>
              <span aria-hidden="true" className="w-8 shrink-0 text-right tabular-nums">
                {n}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <MessageSquareDashed aria-hidden="true" className="size-4" />
        <span className="tabular-nums">{summary.unreplied}</span> without a reply
      </p>
    </section>
  );
}
