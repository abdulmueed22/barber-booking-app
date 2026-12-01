'use client';

import type { MyShop, ShopRequiredItem } from '@barber/shared';
import { AlertCircle, Pencil } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { WEEKDAY_NAMES, WEEK_ORDER, formatTimeOfDay } from '@/lib/format';
import { MISSING_ITEM_STEP, type OnboardingStep } from '@/lib/onboarding';

function SummaryCard({
  title,
  step,
  onEdit,
  children,
}: {
  title: string;
  step: OnboardingStep;
  onEdit: (step: OnboardingStep) => void;
  children: ReactNode;
}) {
  return (
    <Card className="gap-3 p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11"
          onClick={() => onEdit(step)}
        >
          <Pencil aria-hidden="true" />
          Edit<span className="sr-only"> {title.toLowerCase()}</span>
        </Button>
      </div>
      <div className="text-sm text-muted-foreground">{children}</div>
    </Card>
  );
}

/**
 * Focusable error summary for a failed submit: each missing item links to the step that fixes it.
 * Focus moves here when it appears, so keyboard and screen reader users land on it.
 */
export function MissingItems({
  missing,
  onGo,
}: {
  missing: readonly ShopRequiredItem[];
  onGo: (step: OnboardingStep) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [missing]);

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      aria-labelledby="missing-title"
      className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <h3
        id="missing-title"
        className="flex items-center gap-2 font-semibold text-destructive-text"
      >
        <AlertCircle aria-hidden="true" className="size-4" />
        Finish these before you submit
      </h3>
      <ul className="flex flex-col gap-1">
        {missing.map((item) => (
          <li key={item}>
            <Button
              type="button"
              variant="link"
              className="h-auto min-h-11 px-0 text-brand"
              onClick={() => onGo(MISSING_ITEM_STEP[item].step)}
            >
              {MISSING_ITEM_STEP[item].label}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Read-only summary of everything the barber entered, with an Edit link per step. */
export function StepReview({
  shop,
  onEdit,
}: {
  shop: MyShop;
  onEdit: (step: OnboardingStep) => void;
}) {
  const openDays = WEEK_ORDER.map((weekday) =>
    shop.hours.find((h) => h.weekday === weekday),
  ).filter((day) => day !== undefined);

  return (
    <div className="flex flex-col gap-4">
      <SummaryCard title="Details" step={1} onEdit={onEdit}>
        <p className="font-medium text-foreground">{shop.name}</p>
        <p>{shop.phone}</p>
        {shop.description ? <p className="mt-1 line-clamp-3">{shop.description}</p> : null}
      </SummaryCard>
      <SummaryCard title="Address" step={2} onEdit={onEdit}>
        <p>{[shop.address, shop.area, shop.city].filter(Boolean).join(', ') || 'Not set'}</p>
        <p className="tabular-nums">
          {shop.lat !== null && shop.lng !== null
            ? `Pin at ${shop.lat.toFixed(5)}, ${shop.lng.toFixed(5)}`
            : 'No map pin yet'}
        </p>
      </SummaryCard>
      <SummaryCard title="Hours" step={3} onEdit={onEdit}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {openDays.map((day) => (
            <div key={day.weekday} className="contents">
              <dt>{WEEKDAY_NAMES[day.weekday]}</dt>
              <dd className="text-foreground tabular-nums">
                {day.isClosed || !day.opensAt || !day.closesAt
                  ? 'Closed'
                  : `${formatTimeOfDay(day.opensAt)} – ${formatTimeOfDay(day.closesAt)}`}
              </dd>
            </div>
          ))}
        </dl>
      </SummaryCard>
      <SummaryCard title="Services" step={4} onEdit={onEdit}>
        <p>
          {shop.counts.activeServices === 1
            ? '1 visible service'
            : `${shop.counts.activeServices} visible services`}
        </p>
      </SummaryCard>
      <SummaryCard title="Photos" step={5} onEdit={onEdit}>
        <p>
          {shop.logoUrl ? 'Logo added' : 'No logo'} · {shop.coverUrl ? 'Cover added' : 'No cover'} ·{' '}
          {shop.photos.length} gallery {shop.photos.length === 1 ? 'photo' : 'photos'}
        </p>
      </SummaryCard>
    </div>
  );
}
