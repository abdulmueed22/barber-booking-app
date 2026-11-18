import { Check } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { ONBOARDING_STEPS, type OnboardingStep } from '@/lib/onboarding';
import { cn } from '@/lib/utils';

/** Six labelled steps from 768 px; "Step 2 of 6 · Address" with a progress bar below. */
export function WizardStepper({ current }: { current: OnboardingStep }) {
  const total = ONBOARDING_STEPS.length;
  const label = ONBOARDING_STEPS[current - 1]!.label;

  return (
    <nav aria-label="Setup progress">
      <div className="flex flex-col gap-2 md:hidden">
        <p className="text-sm font-medium">
          Step {current} of {total} · {label}
        </p>
        <Progress
          value={(current / total) * 100}
          aria-label={`Step ${current} of ${total}`}
          className="[&>[data-slot=progress-indicator]]:bg-brand"
        />
      </div>
      <ol className="hidden items-center gap-2 md:flex">
        {ONBOARDING_STEPS.map(({ step, label: stepLabel }) => {
          const done = step < current;
          const active = step === current;
          return (
            <li
              key={step}
              aria-current={active ? 'step' : undefined}
              className="flex flex-1 items-center gap-2"
            >
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums transition-colors duration-200',
                  done && 'border-brand bg-brand text-brand-foreground',
                  active && 'border-brand text-brand',
                  !done && !active && 'border-border text-muted-foreground',
                )}
              >
                {done ? <Check aria-hidden="true" className="size-4" /> : step}
              </span>
              <span
                className={cn(
                  'text-sm',
                  active ? 'font-semibold text-foreground' : 'text-muted-foreground',
                )}
              >
                {stepLabel}
                {done ? <span className="sr-only"> (done)</span> : null}
              </span>
              {step < total ? <span aria-hidden="true" className="h-px flex-1 bg-border" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
