import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

const minuteNow = () => Math.floor(Date.now() / 60_000);

/**
 * The current minute (ms since epoch, floored), re-rendering every 60 s. `null` on the server and
 * during hydration, so time-based text starts from the server's value and updates after mount.
 */
export function useMinute(): number | null {
  const minute = useSyncExternalStore(subscribe, minuteNow, () => null);
  return minute === null ? null : minute * 60_000;
}
