'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * Shared error state (task 11.1). Never shows `error.message`: a server error may carry internals. The digest is
 * the id that matches the server log line, so support can find it.
 */
export function ErrorState({
  title = 'Something went wrong',
  description = 'Please try again in a moment.',
  onRetry,
  homeHref,
  homeLabel = 'Go home',
  digest,
  className = '',
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  homeHref?: string;
  homeLabel?: string;
  digest?: string | undefined;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-4 rounded-xl border border-border bg-card px-6 py-10 text-center shadow-sm ${className}`}
    >
      <AlertTriangle aria-hidden="true" className="size-10 text-destructive-text" />
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        {onRetry ? (
          <Button type="button" className="h-11 cursor-pointer" onClick={onRetry}>
            <RotateCcw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
        {homeHref ? (
          <Button asChild variant="outline" className="h-11">
            <Link href={homeHref}>{homeLabel}</Link>
          </Button>
        ) : null}
      </div>
      {digest ? (
        <p className="text-sm text-muted-foreground">
          Reference: <span className="font-mono">{digest}</span>
        </p>
      ) : null}
    </div>
  );
}
