'use client';

import { ErrorState } from '@/components/states/error-state';
import { digestOf } from '@/components/states/route-error';
import './globals.css';

/**
 * Replaces the root layout when it fails (task 11.1). It renders its own document, so it imports the global styles
 * itself; the theme class is not applied here, so it shows the light tokens.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh items-center justify-center bg-background px-4 font-sans text-foreground">
        <title>Something went wrong · Barber Booking</title>
        <main className="w-full max-w-xl">
          <ErrorState
            description="The app could not load. Check your connection and try again."
            onRetry={retry}
            homeHref="/"
            digest={digestOf(error)}
          />
        </main>
      </body>
    </html>
  );
}
