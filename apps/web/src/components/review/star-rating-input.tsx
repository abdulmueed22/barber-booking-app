'use client';

import { RATING_WORDS } from '@barber/shared';
import { Star } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  value: number | null;
  onChange: (value: number) => void;
  /** Id of the error message, linked with aria-describedby. */
  errorId?: string;
  invalid?: boolean;
  /** Receives the first radio, so a dialog can focus it on open. */
  firstRef?: React.Ref<HTMLInputElement>;
};

const nameOf = (n: number) => `${n} ${n === 1 ? 'star' : 'stars'}, ${RATING_WORDS[n]}`;

/**
 * Five native radios styled as 44 × 44 px stars (spec 7.2). Arrow keys move and select like any radio
 * group, hover previews the value, and the chosen word shows as text so the value never depends on colour.
 */
export function StarRatingInput({ value, onChange, errorId, invalid, firstRef }: Props) {
  const name = useId();
  const labelId = `${name}-label`;
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;

  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-sm font-medium">
        Your rating
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          aria-describedby={errorId}
          aria-invalid={invalid || undefined}
          className="flex"
          onMouseLeave={() => setHover(null)}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="relative flex size-11 cursor-pointer items-center justify-center rounded-lg has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/60"
              onMouseEnter={() => setHover(n)}
            >
              <input
                ref={n === 1 ? firstRef : undefined}
                type="radio"
                name={name}
                value={n}
                checked={value === n}
                onChange={() => onChange(n)}
                aria-label={nameOf(n)}
                className="peer absolute inset-0 cursor-pointer appearance-none rounded-lg focus-visible:outline-none"
              />
              <Star
                aria-hidden="true"
                className={cn(
                  'pointer-events-none size-7 transition-colors duration-150 motion-reduce:transition-none',
                  n <= shown ? 'fill-brand text-brand' : 'fill-transparent text-muted-foreground',
                )}
              />
            </label>
          ))}
        </div>
        <span aria-hidden="true" className="min-w-20 text-sm font-medium text-muted-foreground">
          {shown > 0 ? RATING_WORDS[shown] : 'Not rated'}
        </span>
      </div>
    </div>
  );
}
