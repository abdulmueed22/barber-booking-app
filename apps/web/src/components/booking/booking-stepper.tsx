'use client';

import { Check } from 'lucide-react';
import { FLOW_STEPS, type FlowStep } from '@/lib/booking-flow';
import { cn } from '@/lib/utils';

type Props = {
  current: FlowStep;
  /** Label shown for a done step instead of its name (e.g. the chosen barber). */
  doneLabels?: Partial<Record<FlowStep, string>>;
  onJump: (step: FlowStep) => void;
};

/** Four labelled steps. Done steps jump back; later steps are disabled (spec 5.4). */
export function BookingStepper({ current, doneLabels = {}, onJump }: Props) {
  return (
    <nav aria-label="Booking steps">
      <p className="sr-only">
        Step {current} of {FLOW_STEPS.length}
      </p>
      <ol className="grid grid-cols-4 gap-2">
        {FLOW_STEPS.map(({ step, label }) => {
          const done = step < current;
          const active = step === current;
          return (
            <li key={step}>
              <button
                type="button"
                disabled={!done}
                onClick={() => onJump(step)}
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex min-h-11 w-full flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-center text-xs font-medium transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none sm:text-sm',
                  done && 'cursor-pointer text-foreground hover:bg-accent',
                  active && 'text-brand',
                  !done && !active && 'text-muted-foreground',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full border text-xs tabular-nums',
                    done && 'border-brand bg-brand text-brand-foreground',
                    active && 'border-brand text-brand',
                    !done && !active && 'border-border',
                  )}
                >
                  {done ? <Check className="size-4" /> : step}
                </span>
                <span className="line-clamp-1">
                  {done && doneLabels[step] ? doneLabels[step] : label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
