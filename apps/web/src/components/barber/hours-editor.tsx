'use client';

import { putShopHoursSchema, type ShopHoursDay } from '@barber/shared';
import { Copy } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { FormAlert } from '@/components/auth/form-alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { WEEKDAY_NAMES, WEEK_ORDER } from '@/lib/format';
import { apiErrorMessage } from '@/lib/form-errors';
import { useSaveHours } from '@/lib/queries/barber';

const DEFAULT_OPEN = { opensAt: '10:00', closesAt: '20:00' };
/** Monday's hours go to Tuesday–Friday. */
const COPY_TARGETS = [2, 3, 4, 5];

type Props = {
  hours: readonly ShopHoursDay[];
  onSaved?: (hours: ShopHoursDay[]) => void;
  actions: (busy: boolean) => ReactNode;
};

type RowErrors = Partial<Record<number, string>>;

function sortedWeek(hours: readonly ShopHoursDay[]): ShopHoursDay[] {
  return WEEK_ORDER.map(
    (weekday) =>
      hours.find((h) => h.weekday === weekday) ?? {
        weekday,
        isClosed: true,
        opensAt: null,
        closesAt: null,
      },
  );
}

/** Seven rows (Monday first) with an Open switch and two native time inputs each. */
export function HoursEditor({ hours, onSaved, actions }: Props) {
  const save = useSaveHours();
  const [week, setWeek] = useState(() => sortedWeek(hours));
  const [rowErrors, setRowErrors] = useState<RowErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  function change(weekday: number, patch: Partial<ShopHoursDay>) {
    setWeek((days) => days.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)));
    setRowErrors((errors) => ({ ...errors, [weekday]: undefined }));
  }

  function toggle(weekday: number, open: boolean) {
    const day = week.find((d) => d.weekday === weekday)!;
    change(
      weekday,
      open
        ? {
            isClosed: false,
            opensAt: day.opensAt ?? DEFAULT_OPEN.opensAt,
            closesAt: day.closesAt ?? DEFAULT_OPEN.closesAt,
          }
        : { isClosed: true, opensAt: null, closesAt: null },
    );
  }

  function copyMonday() {
    const monday = week.find((d) => d.weekday === 1)!;
    setWeek((days) =>
      days.map((d) =>
        COPY_TARGETS.includes(d.weekday)
          ? { ...d, isClosed: monday.isClosed, opensAt: monday.opensAt, closesAt: monday.closesAt }
          : d,
      ),
    );
    setRowErrors({});
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = putShopHoursSchema.safeParse({ hours: week });
    if (!parsed.success) {
      const errors: RowErrors = {};
      for (const issue of parsed.error.issues) {
        const index = issue.path[1];
        if (typeof index === 'number') errors[week[index]!.weekday] ??= issue.message;
      }
      setRowErrors(errors);
      const first = WEEK_ORDER.find((w) => errors[w]);
      if (first !== undefined) document.getElementById(`hours-${first}-open`)?.focus();
      return;
    }
    try {
      const { hours: saved } = await save.mutateAsync(parsed.data.hours);
      setWeek(sortedWeek(saved));
      onSaved?.(saved);
    } catch (error) {
      setFormError(apiErrorMessage(error));
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
      {formError ? <FormAlert message={formError} /> : null}
      <div className="flex justify-end">
        <Button type="button" variant="outline" onClick={copyMonday} className="min-h-11">
          <Copy aria-hidden="true" />
          Copy Monday to all weekdays
        </Button>
      </div>
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {week.map((day) => {
          const name = WEEKDAY_NAMES[day.weekday]!;
          const error = rowErrors[day.weekday];
          const errorId = `hours-${day.weekday}-error`;
          return (
            <li key={day.weekday} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex min-h-11 items-center gap-3 sm:w-48">
                <Switch
                  id={`hours-${day.weekday}-open`}
                  checked={!day.isClosed}
                  onCheckedChange={(open) => toggle(day.weekday, open)}
                  aria-label={`Open on ${name}`}
                  className="cursor-pointer data-[state=checked]:bg-brand"
                />
                <Label htmlFor={`hours-${day.weekday}-open`} className="cursor-pointer text-base">
                  {name}
                </Label>
              </div>
              {day.isClosed ? (
                <p className="text-muted-foreground sm:flex-1">Closed</p>
              ) : (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <Label htmlFor={`hours-${day.weekday}-opens`} className="sr-only">
                    {name} opening time
                  </Label>
                  <Input
                    id={`hours-${day.weekday}-opens`}
                    type="time"
                    step={300}
                    value={day.opensAt ?? ''}
                    onChange={(event) =>
                      change(day.weekday, { opensAt: event.target.value || null })
                    }
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                    className="w-36 tabular-nums"
                  />
                  <span aria-hidden="true" className="text-muted-foreground">
                    to
                  </span>
                  <Label htmlFor={`hours-${day.weekday}-closes`} className="sr-only">
                    {name} closing time
                  </Label>
                  <Input
                    id={`hours-${day.weekday}-closes`}
                    type="time"
                    step={300}
                    value={day.closesAt ?? ''}
                    onChange={(event) =>
                      change(day.weekday, { closesAt: event.target.value || null })
                    }
                    aria-invalid={!!error}
                    aria-describedby={error ? errorId : undefined}
                    className="w-36 tabular-nums"
                  />
                </div>
              )}
              {error ? (
                <p
                  id={errorId}
                  role="alert"
                  className="text-sm text-destructive-text sm:basis-full"
                >
                  {error}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {actions(save.isPending)}
    </form>
  );
}
