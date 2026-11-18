'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useTransition, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { hrefFor, type SearchState } from '@/lib/shop-search';

type SearchNavigation = {
  state: SearchState;
  isPending: boolean;
  navigate: (next: SearchState) => void;
};

const SearchNavigationContext = createContext<SearchNavigation | null>(null);

/**
 * Shares the current URL state and one navigation transition between the filter controls,
 * so the results can dim (`aria-busy`) while the next page loads.
 */
export function SearchNavigationProvider({
  state,
  children,
}: {
  state: SearchState;
  children: ReactNode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const navigate = (next: SearchState) => {
    startTransition(() => {
      router.push(hrefFor(next), { scroll: false });
    });
  };
  return (
    <SearchNavigationContext.Provider value={{ state, isPending, navigate }}>
      {children}
    </SearchNavigationContext.Provider>
  );
}

export function useSearchNavigation(): SearchNavigation {
  const value = useContext(SearchNavigationContext);
  if (!value) throw new Error('useSearchNavigation needs <SearchNavigationProvider>');
  return value;
}

/** Wraps the results; dims them while a new search is on its way. */
export function PendingRegion({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { isPending } = useSearchNavigation();
  return (
    <div
      aria-busy={isPending}
      className={cn(
        'transition-opacity duration-200 motion-reduce:transition-none',
        isPending && 'opacity-60',
        className,
      )}
    >
      {children}
    </div>
  );
}
