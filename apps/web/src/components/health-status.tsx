'use client';

import { CheckCircle2, Loader2, RotateCw, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { useHealth } from '@/lib/queries/health';

function errorLabel(error: unknown): string {
  if (error instanceof ApiError && error.status === 503) return 'API is up, database is down';
  return 'API unreachable';
}

/** Setup check: shows whether the API and database answer. One atomic live region. */
export function HealthStatus() {
  const { data, error, isPending, isFetching, refetch } = useHealth();
  const isError = !data && error !== null;

  const retry = () => {
    if (!isFetching) void refetch();
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-busy={isPending}
        className="flex min-h-12 items-start gap-3"
      >
        {isPending && (
          <>
            <Skeleton aria-hidden="true" className="mt-0.5 size-6 rounded-full" />
            <div className="flex flex-col gap-2" aria-hidden="true">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-32" />
            </div>
            <span className="sr-only">Checking API…</span>
          </>
        )}

        {data && (
          <>
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-success" />
            <div>
              <p className="font-medium">API ok</p>
              <p className="text-muted-foreground">Database ok</p>
            </div>
          </>
        )}

        {isError && (
          <>
            <XCircle aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-destructive" />
            <div>
              <p className="font-medium">{errorLabel(error)}</p>
              <p className="text-muted-foreground">
                Start the API with npm run dev, then try again.
              </p>
            </div>
          </>
        )}
      </div>

      {isError && (
        <Button
          type="button"
          variant="secondary"
          onClick={retry}
          aria-disabled={isFetching}
          className="self-start aria-disabled:opacity-70"
        >
          {isFetching ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <RotateCw aria-hidden="true" />
          )}
          Try again
        </Button>
      )}
    </div>
  );
}
