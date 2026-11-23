'use client';

import type { BarberCalendarStaff, CalendarView } from '@barber/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { rangeLabel } from '@/lib/calendar-layout';

export type CalendarState = {
  view: CalendarView;
  date: string;
  staff: string;
  cancelled: boolean;
};

/** Navigation and filters of the calendar (spec 6.2). Wraps onto several lines on small screens. */
export function CalendarToolbar({
  state,
  staff,
  zoneNote,
  onChange,
  onStep,
  onToday,
  action,
}: {
  state: CalendarState;
  staff: BarberCalendarStaff[];
  /** "Times in Pakistan Standard Time" when the browser zone differs. */
  zoneNote: string | null;
  onChange: (patch: Partial<CalendarState>) => void;
  onStep: (direction: -1 | 1) => void;
  onToday: () => void;
  action: React.ReactNode;
}) {
  const unit = state.view === 'week' ? 'week' : 'day';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11 cursor-pointer"
          aria-label={`Previous ${unit}`}
          onClick={() => onStep(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11 cursor-pointer"
          aria-label={`Next ${unit}`}
          onClick={() => onStep(1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        <Button type="button" variant="outline" className="h-11 cursor-pointer" onClick={onToday}>
          Today
        </Button>
        <p aria-live="polite" className="min-w-0 flex-1 font-heading text-lg font-semibold">
          {rangeLabel(state.date, state.view)}
        </p>
        <div className="w-full sm:w-auto">{action}</div>
      </div>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <ToggleGroup
          type="single"
          variant="outline"
          value={state.view}
          onValueChange={(value) => value && onChange({ view: value as CalendarView })}
          aria-label="Calendar view"
        >
          <ToggleGroupItem value="day" className="h-11 cursor-pointer px-4">
            Day
          </ToggleGroupItem>
          <ToggleGroupItem value="week" className="h-11 cursor-pointer px-4">
            Week
          </ToggleGroupItem>
        </ToggleGroup>

        <div className="flex flex-col gap-1">
          <Label htmlFor="calendar-date" className="text-xs text-muted-foreground">
            Go to date
          </Label>
          <Input
            id="calendar-date"
            type="date"
            className="h-11 w-auto"
            value={state.date}
            onChange={(event) => event.target.value && onChange({ date: event.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1">
          <Label htmlFor="calendar-staff" className="text-xs text-muted-foreground">
            Barber
          </Label>
          <NativeSelect
            id="calendar-staff"
            className="h-11"
            value={state.staff}
            onChange={(event) => onChange({ staff: event.target.value })}
          >
            <NativeSelectOption value="all">All staff</NativeSelectOption>
            {staff.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {s.isActive ? s.name : `${s.name} (inactive)`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>

        <div className="flex min-h-11 items-center gap-2">
          <Switch
            id="calendar-cancelled"
            checked={state.cancelled}
            onCheckedChange={(checked) => onChange({ cancelled: checked })}
          />
          <Label htmlFor="calendar-cancelled" className="cursor-pointer">
            Show cancelled
          </Label>
        </div>

        {zoneNote && <p className="text-sm text-muted-foreground">{zoneNote}</p>}
      </div>
    </div>
  );
}
