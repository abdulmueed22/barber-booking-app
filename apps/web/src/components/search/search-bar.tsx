import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { searchQueryToParams, type SearchState } from '@/lib/shop-search';

/**
 * Free-text search. A plain GET form (works without JavaScript); the other current filters ride
 * along as hidden inputs, and a new search starts at page 1.
 */
export function SearchBar({ state }: { state: SearchState }) {
  const hidden = searchQueryToParams({ ...state, q: undefined, page: 1 });
  // A relevance sort only makes sense with the old text.
  if (hidden.get('sort') === 'relevance') hidden.delete('sort');
  return (
    <form
      action="/shops"
      method="get"
      role="search"
      aria-label="Search shops"
      className="flex gap-2"
    >
      {[...hidden.entries()].map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <label htmlFor="shop-search" className="sr-only">
        Search by shop, area or city
      </label>
      <Input
        id="shop-search"
        type="search"
        name="q"
        key={state.q ?? ''}
        defaultValue={state.q ?? ''}
        placeholder="Search by shop, area or city"
        enterKeyHint="search"
        minLength={2}
        maxLength={100}
        className="h-11 flex-1 text-base"
      />
      <Button
        type="submit"
        aria-label="Search"
        className="h-11 cursor-pointer bg-brand px-4 text-brand-foreground hover:bg-brand/90"
      >
        <Search aria-hidden="true" />
        <span className="hidden sm:inline">Search</span>
      </Button>
    </form>
  );
}
