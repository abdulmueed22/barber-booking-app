import * as React from 'react';

/** Below this width the barber sidebar becomes a sheet (spec 3.9). Matches Tailwind `lg`. */
const MOBILE_BREAKPOINT = 1024;

/** True below `breakpoint` px. Default 1024 (Tailwind `lg`); the filter sheet also asks for 640. */
export function useIsMobile(breakpoint: number = MOBILE_BREAKPOINT) {
  const query = `(max-width: ${breakpoint - 1}px)`;
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
