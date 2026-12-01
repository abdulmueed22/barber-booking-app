'use client';

import type { GeocodeResult } from '@barber/shared';
import { Loader2, MapPinned } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, api } from '@/lib/api';
import type { LatLng } from './location-picker-map';

const LocationPickerMap = dynamic(() => import('./location-picker-map'), {
  ssr: false,
  loading: () => <Skeleton className="h-60 w-full rounded-xl sm:h-72" />,
});

type Props = {
  value: LatLng | null;
  onChange: (value: LatLng) => void;
  address: string;
  area?: string | null;
  city: string;
  /** Inline error from the parent form, such as a missing pin. */
  error?: string;
};

type Draft = { lat: string; lng: string; base: LatLng | null };

const fmt = (value: number | undefined) => (value === undefined ? '' : value.toFixed(6));

/** Same point by value: form libraries may hand back a copy of the object we passed to onChange. */
const samePoint = (a: LatLng | null, b: LatLng | null) =>
  a === b || (a !== null && b !== null && a.lat === b.lat && a.lng === b.lng);

function parseCoordinate(text: string, limit: number): number | null {
  if (text.trim() === '') return null;
  const value = Number(text);
  return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
}

/**
 * Address search (Nominatim through the API, only on click), a draggable map pin, and latitude and
 * longitude inputs as the non-drag alternative (WCAG 2.2 dragging movements).
 */
export function LocationPicker({ value, onChange, address, area, city, error }: Props) {
  const id = useId();
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [choices, setChoices] = useState<GeocodeResult[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);

  // A draft only applies to the value it was typed against; a new pin from the map resets it.
  const shown =
    draft && samePoint(draft.base, value)
      ? draft
      : { lat: fmt(value?.lat), lng: fmt(value?.lng), base: value };

  function edit(field: 'lat' | 'lng', text: string) {
    const next = { ...shown, [field]: text };
    const lat = parseCoordinate(next.lat, 90);
    const lng = parseCoordinate(next.lng, 180);
    if (lat !== null && lng !== null) {
      const point = { lat, lng };
      setDraft({ ...next, base: point });
      onChange(point);
    } else {
      setDraft({ ...next, base: value });
    }
  }

  function pick(result: GeocodeResult) {
    setChoices([]);
    setMessage(null);
    onChange({ lat: result.lat, lng: result.lng });
  }

  async function find() {
    const query = [address, area, city]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(', ');
    if (query.length < 3) {
      setMessage('Enter the address and city first.');
      return;
    }
    setSearching(true);
    setMessage(null);
    setChoices([]);
    try {
      const { results } = await api.get<{ results: GeocodeResult[] }>(
        `/api/v1/geocode?q=${encodeURIComponent(query)}`,
      );
      if (results.length === 0) {
        setMessage("We couldn't find that address. Drag the pin or enter the coordinates.");
      } else if (results.length === 1) {
        pick(results[0]!);
      } else {
        setChoices(results);
      }
    } catch (err) {
      setMessage(
        err instanceof ApiError && err.code === 'RATE_LIMITED'
          ? err.message
          : 'Map search is unavailable right now. Drag the pin or enter the coordinates.',
      );
    } finally {
      setSearching(false);
    }
  }

  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => void find()}
          disabled={searching}
          className="min-h-11 cursor-pointer"
        >
          {searching ? (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <MapPinned aria-hidden="true" />
          )}
          Find on map
        </Button>
        <p className="text-sm text-muted-foreground">Or click the map, or drag the pin.</p>
      </div>

      {message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      ) : null}

      {choices.length > 0 ? (
        <fieldset className="flex flex-col gap-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium">Which one is your shop?</legend>
          {choices.map((choice) => (
            <Button
              key={`${choice.lat},${choice.lng}`}
              type="button"
              variant="ghost"
              className="h-auto min-h-11 cursor-pointer justify-start text-left whitespace-normal"
              onClick={() => pick(choice)}
            >
              {choice.displayName}
            </Button>
          ))}
        </fieldset>
      ) : null}

      <LocationPickerMap value={value} onChange={onChange} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-lat`}>Latitude</Label>
          <Input
            id={`${id}-lat`}
            inputMode="decimal"
            value={shown.lat}
            onChange={(event) => edit('lat', event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-lng`}>Longitude</Label>
          <Input
            id={`${id}-lng`}
            inputMode="decimal"
            value={shown.lng}
            onChange={(event) => edit('lng', event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="tabular-nums"
          />
        </div>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
