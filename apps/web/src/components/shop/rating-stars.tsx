import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatRating } from '@/lib/format';

/** One brass star, the average and the review count. Screen readers get one full sentence. */
export function RatingStars({
  avg,
  count,
  className,
  showCount = true,
}: {
  avg: number;
  count: number;
  className?: string;
  showCount?: boolean;
}) {
  const label =
    count === 0
      ? 'No reviews yet'
      : `Rated ${avg.toFixed(1)} out of 5 from ${count} ${count === 1 ? 'review' : 'reviews'}`;
  return (
    <span
      role="img"
      aria-label={label}
      className={cn('inline-flex items-center gap-1 text-sm tabular-nums', className)}
    >
      <Star aria-hidden="true" className="size-4 fill-brand text-brand" />
      <span aria-hidden="true" className="font-semibold">
        {formatRating(avg, count)}
      </span>
      {showCount && count > 0 && (
        <span aria-hidden="true" className="text-muted-foreground">
          ({count} {count === 1 ? 'review' : 'reviews'})
        </span>
      )}
    </span>
  );
}
