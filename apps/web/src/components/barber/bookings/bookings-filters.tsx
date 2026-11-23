'use client';

import { BOOKING_STATUSES, type BookingStatus, type StaffMember } from '@barber/shared';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BOOKING_STATUS_ICONS } from '@/components/booking/booking-status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  isDefaultFilters,
  MIN_SEARCH,
  PRESET_LABELS,
  PRESETS,
  type BookingFilters,
  type Preset,
} from '@/lib/barber-bookings-filters';
import { bookingStatusLabel } from '@/lib/booking-status';

const SEARCH_DEBOUNCE_MS = 300;

/** Date preset, status chips, staff and customer search (spec 6.3). Stacks at 360 px. */
export function BookingsFilters({
  filters,
  staff,
  onChange,
  onClear,
}: {
  filters: BookingFilters;
  staff: StaffMember[];
  onChange: (patch: Partial<Omit<BookingFilters, 'page'>>) => void;
  onClear: () => void;
}) {
  const [search, setSearch] = useState(filters.q);
  const [urlQ, setUrlQ] = useState(filters.q);

  // Keep the box in step with the URL (Back, Clear filters): adjust state while rendering, not in an effect.
  if (filters.q !== urlQ) {
    setUrlQ(filters.q);
    setSearch(filters.q);
  }

  useEffect(() => {
    const value = search.trim();
    if (value === filters.q || (value.length > 0 && value.length < MIN_SEARCH)) return;
    const id = setTimeout(() => onChange({ q: value }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [search, filters.q, onChange]);

  const tooShort = search.trim().length > 0 && search.trim().length < MIN_SEARCH;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="bookings-search" className="sr-only">
          Search customer
        </Label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="bookings-search"
            type="search"
            className="h-11 px-9 [&::-webkit-search-cancel-button]:appearance-none"
            placeholder="Name, phone or email"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-describedby={tooShort ? 'bookings-search-hint' : undefined}
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Clear search"
              className="absolute top-0 right-0 size-11 cursor-pointer"
              onClick={() => {
                setSearch('');
                onChange({ q: '' });
              }}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
        {tooShort && (
          <p id="bookings-search-hint" className="text-sm text-muted-foreground">
            Type at least {MIN_SEARCH} characters to search.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <ToggleGroup
          type="single"
          variant="outline"
          value={filters.preset}
          onValueChange={(value) =>
            value && onChange({ preset: value as Preset, from: '', to: '' })
          }
          aria-label="Dates"
          className="flex-wrap"
        >
          {PRESETS.map((p) => (
            <ToggleGroupItem key={p} value={p} className="h-11 cursor-pointer px-3">
              {PRESET_LABELS[p]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {filters.preset === 'custom' && (
          <div className="flex flex-wrap gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="bookings-from" className="text-xs text-muted-foreground">
                From
              </Label>
              <Input
                id="bookings-from"
                type="date"
                className="h-11 w-auto"
                value={filters.from}
                onChange={(event) => onChange({ from: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="bookings-to" className="text-xs text-muted-foreground">
                To
              </Label>
              <Input
                id="bookings-to"
                type="date"
                className="h-11 w-auto"
                value={filters.to}
                onChange={(event) => onChange({ to: event.target.value })}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1">
          <Label htmlFor="bookings-staff" className="text-xs text-muted-foreground">
            Barber
          </Label>
          <NativeSelect
            id="bookings-staff"
            className="h-11"
            value={filters.staff}
            onChange={(event) => onChange({ staff: event.target.value })}
          >
            <NativeSelectOption value="">All staff</NativeSelectOption>
            {staff.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.isActive ? m.name : `${m.name} (inactive)`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="multiple"
          variant="outline"
          value={filters.status}
          onValueChange={(value) => onChange({ status: value as BookingStatus[] })}
          aria-label="Status"
          className="flex-wrap"
        >
          {BOOKING_STATUSES.map((s) => {
            const Icon = BOOKING_STATUS_ICONS[s];
            return (
              <ToggleGroupItem key={s} value={s} className="h-11 cursor-pointer gap-1.5 px-3">
                <Icon aria-hidden="true" className="size-4" />
                {bookingStatusLabel(s)}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        {!isDefaultFilters(filters) && (
          <Button
            type="button"
            variant="link"
            className="h-11 cursor-pointer px-1 text-brand"
            onClick={onClear}
          >
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}
