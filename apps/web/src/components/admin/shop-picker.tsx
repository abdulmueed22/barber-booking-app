'use client';

import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useShopOptions } from '@/lib/queries/admin';
import { cn } from '@/lib/utils';

export type PickedShop = { id: string; name: string };

/**
 * Search-as-you-type shop filter (tasks 9.4, 9.6). Lists up to 8 approved shops. The caller keeps the picked
 * id and name in the URL, so the label survives a reload without another request.
 */
export function ShopPicker({
  value,
  onChange,
}: {
  value: PickedShop | null;
  onChange: (shop: PickedShop | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const options = useShopOptions(q, open);

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label={value ? `Shop: ${value.name}. Change shop` : 'Filter by shop'}
            className="h-11 w-full cursor-pointer justify-between gap-2 sm:w-64"
          >
            <span className={cn('truncate', !value && 'text-muted-foreground')}>
              {value ? value.name : 'All shops'}
            </span>
            <ChevronsUpDown aria-hidden="true" className="opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] p-2">
          <label htmlFor={`${id}-q`} className="sr-only">
            Search shops
          </label>
          <Input
            id={`${id}-q`}
            className="h-11"
            placeholder="Search shops"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <ul aria-label="Shops" className="mt-2 flex max-h-64 flex-col overflow-y-auto">
            {options.isFetching && !options.data ? (
              <li className="flex items-center gap-2 p-3 text-sm text-muted-foreground">
                <Loader2
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
                Searching…
              </li>
            ) : options.data && options.data.length === 0 ? (
              <li className="p-3 text-sm text-muted-foreground">No shops found</li>
            ) : (
              options.data?.map((shop) => (
                <li key={shop.id}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 text-left text-sm transition-colors duration-150 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() => {
                      onChange({ id: shop.id, name: shop.name });
                      setOpen(false);
                    }}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{shop.name}</span>
                      {shop.city ? (
                        <span className="truncate text-xs text-muted-foreground">{shop.city}</span>
                      ) : null}
                    </span>
                    {value?.id === shop.id ? <Check aria-hidden="true" className="size-4" /> : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </PopoverContent>
      </Popover>
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Clear shop filter"
          className="size-11 cursor-pointer"
          onClick={() => onChange(null)}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
