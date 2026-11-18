'use client';

import { RADIUS_KM } from '@barber/shared';
import { Loader2, LocateFixed } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { useSearchNavigation } from '@/components/search/search-navigation';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { withFilter } from '@/lib/shop-search';

/** About 110 m: precise enough for a 2 km radius, not a home address (spec 4 §6 Q5). */
export const roundCoordinate = (value: number) => Math.round(value * 1000) / 1000;

const DEFAULT_RADIUS = 5;
const noop = () => () => undefined;

const MESSAGES = {
  denied: 'Location is turned off. Allow location for this site, or search by city.',
  failed: "We couldn't find your location. Try again or search by city.",
} as const;

/** "Near me" asks for the browser location only on click, then searches nearest first. */
export function NearMeControl() {
  const { state, navigate } = useSearchNavigation();
  const supported = useSyncExternalStore(
    noop,
    () => typeof navigator !== 'undefined' && 'geolocation' in navigator,
    () => false,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof MESSAGES | null>(null);
  const hasPoint = state.lat !== undefined && state.lng !== undefined;

  if (!supported) return null;

  const locate = () => {
    setBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBusy(false);
        navigate(
          withFilter(state, {
            lat: roundCoordinate(position.coords.latitude),
            lng: roundCoordinate(position.coords.longitude),
            radiusKm: state.radiusKm ?? DEFAULT_RADIUS,
            sort: 'distance',
          }),
        );
      },
      (failure) => {
        setBusy(false);
        setError(failure.code === failure.PERMISSION_DENIED ? 'denied' : 'failed');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 cursor-pointer gap-2"
          onClick={locate}
          disabled={busy}
          aria-describedby={error ? 'near-me-status' : undefined}
        >
          {busy ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <LocateFixed aria-hidden="true" />
          )}
          {busy ? 'Finding you…' : 'Near me'}
        </Button>
        {hasPoint && (
          <>
            <label htmlFor="near-radius" className="sr-only">
              Distance
            </label>
            <NativeSelect
              id="near-radius"
              value={String(state.radiusKm ?? DEFAULT_RADIUS)}
              onChange={(e) => navigate(withFilter(state, { radiusKm: Number(e.target.value) }))}
              className="h-11 text-base sm:text-sm"
            >
              {RADIUS_KM.map((km) => (
                <NativeSelectOption key={km} value={km}>
                  Within {km} km
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </>
        )}
      </div>
      <p id="near-me-status" role="status" className="text-sm text-muted-foreground">
        {error ? MESSAGES[error] : ''}
      </p>
    </div>
  );
}
