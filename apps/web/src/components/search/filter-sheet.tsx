'use client';

import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { FilterFields, type FilterOptions } from '@/components/search/filter-panel';
import { useSearchNavigation } from '@/components/search/search-navigation';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { activeFilterCount, withFilter, type SearchState } from '@/lib/shop-search';

/** Filters below 1024 px. Changes stay local until "Show results"; closing discards them. */
export function FilterSheet({ options }: { options: FilterOptions }) {
  const { state, navigate } = useSearchNavigation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SearchState>(state);
  const phone = useIsMobile(640);
  const count = activeFilterCount(state);

  const onOpenChange = (next: boolean) => {
    if (next) setDraft(state);
    setOpen(next);
  };
  const clearAll = () =>
    setDraft(
      withFilter(draft, {
        city: undefined,
        category: undefined,
        minPrice: undefined,
        maxPrice: undefined,
        minRating: undefined,
        openNow: undefined,
        lat: undefined,
        lng: undefined,
      }),
    );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button variant="outline" className="h-11 cursor-pointer gap-2">
          <SlidersHorizontal aria-hidden="true" />
          Filters
          {count > 0 && (
            <span className="rounded-full bg-brand px-2 text-xs text-brand-foreground tabular-nums">
              {count}
              <span className="sr-only"> active</span>
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side={phone ? 'bottom' : 'left'}
        className={phone ? 'max-h-[85dvh] rounded-t-xl' : undefined}
      >
        <SheetHeader>
          <SheetTitle className="font-heading text-xl">Filters</SheetTitle>
          <SheetDescription>Narrow the list, then show the results.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-4">
          <FilterFields
            value={draft}
            onChange={(patch) => setDraft(withFilter(draft, patch))}
            options={options}
          />
        </div>
        <SheetFooter className="sticky bottom-0 grid grid-cols-[auto_1fr] gap-3 border-t border-border bg-background pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="ghost" className="h-11 cursor-pointer" onClick={clearAll}>
            Clear all
          </Button>
          <Button
            className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
            onClick={() => {
              navigate(draft);
              setOpen(false);
            }}
          >
            Show results
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
