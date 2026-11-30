'use client';

import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export default function ShopsError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <form
        action="/shops"
        method="get"
        role="search"
        aria-label="Search shops"
        className="flex gap-2"
      >
        <label htmlFor="shop-search-error" className="sr-only">
          Search by shop, area or city
        </label>
        <input
          id="shop-search-error"
          type="search"
          name="q"
          placeholder="Search by shop, area or city"
          className="h-11 flex-1 rounded-lg border border-input bg-transparent px-3 text-base focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        />
        <Button
          type="submit"
          className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          Search
        </Button>
      </form>
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load shops right now.</AlertTitle>
        <AlertDescription>
          <p>Check your connection and try again.</p>
          <Button variant="outline" className="mt-3 h-11 cursor-pointer" onClick={() => retry()}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </main>
  );
}
