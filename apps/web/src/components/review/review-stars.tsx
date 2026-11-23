import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A read-only row of five stars, filled up to `rating`. Screen readers hear "Rated 4 out of 5". */
export function ReviewStars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`Rated ${rating} out of 5`}
      className={cn('inline-flex items-center gap-0.5', className)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn(
            'size-4',
            n <= rating ? 'fill-brand text-brand' : 'fill-transparent text-muted-foreground',
          )}
        />
      ))}
    </span>
  );
}
