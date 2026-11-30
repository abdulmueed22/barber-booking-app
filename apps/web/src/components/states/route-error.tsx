'use client';

import { useEffect } from 'react';
import { ErrorState } from './error-state';

/** Narrows the thrown value: only an `Error` from a Server Component carries a digest. */
export function digestOf(error: unknown): string | undefined {
  if (error instanceof Error && 'digest' in error && typeof error.digest === 'string') {
    return error.digest;
  }
  return undefined;
}

/**
 * Body of every route-group `error.tsx` (task 11.1). `retry()` (Next 16.2+) re-fetches server data, unlike
 * `reset()`, which only re-renders (Phase 4 review).
 */
export function RouteError({
  error,
  retry,
  homeHref,
  homeLabel,
}: {
  error: unknown;
  retry: () => void;
  homeHref: string;
  homeLabel?: string;
}) {
  useEffect(() => {
    // The browser console only; the server already logged it under the digest.
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10">
      <ErrorState
        description="This page could not load. Check your connection and try again."
        onRetry={retry}
        homeHref={homeHref}
        {...(homeLabel ? { homeLabel } : {})}
        digest={digestOf(error)}
      />
    </div>
  );
}
