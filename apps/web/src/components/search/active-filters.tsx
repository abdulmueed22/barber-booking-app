'use client';

import type { Category } from '@barber/shared';
import { X } from 'lucide-react';
import { useSearchNavigation } from '@/components/search/search-navigation';
import { formatPrice } from '@/lib/format';
import { withFilter, type SearchPatch, type SearchState } from '@/lib/shop-search';

type Chip = { key: string; label: string; patch: SearchPatch };

export function filterChips(state: SearchState, categories: Category[]): Chip[] {
  const chips: Chip[] = [];
  if (state.q) chips.push({ key: 'q', label: `“${state.q}”`, patch: { q: undefined } });
  if (state.category) {
    const name = categories.find((c) => c.slug === state.category)?.name ?? state.category;
    chips.push({ key: 'category', label: name, patch: { category: undefined } });
  }
  if (state.minPrice !== undefined || state.maxPrice !== undefined) {
    const label =
      state.minPrice !== undefined && state.maxPrice !== undefined
        ? `PKR ${formatPrice(state.minPrice).slice(4)}–${formatPrice(state.maxPrice).slice(4)}`
        : state.minPrice !== undefined
          ? `From ${formatPrice(state.minPrice)}`
          : `Up to ${formatPrice(state.maxPrice!)}`;
    chips.push({ key: 'price', label, patch: { minPrice: undefined, maxPrice: undefined } });
  }
  if (state.minRating !== undefined) {
    chips.push({
      key: 'rating',
      label: `${state.minRating}+ stars`,
      patch: { minRating: undefined },
    });
  }
  if (state.openNow) chips.push({ key: 'open', label: 'Open now', patch: { openNow: undefined } });
  if (state.city) chips.push({ key: 'city', label: state.city, patch: { city: undefined } });
  if (state.lat !== undefined) {
    chips.push({
      key: 'near',
      label: state.radiusKm ? `Within ${state.radiusKm} km of you` : 'Near you',
      patch: { lat: undefined, lng: undefined },
    });
  }
  return chips;
}

/** One removable chip per active filter, plus "Clear all". Chips wrap; they never clip. */
export function ActiveFilters({ categories }: { categories: Category[] }) {
  const { state, navigate } = useSearchNavigation();
  const chips = filterChips(state, categories);
  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active filters" role="group">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => navigate(withFilter(state, chip.patch))}
          aria-label={`Remove filter: ${chip.label}`}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm shadow-sm transition-colors duration-150 hover:border-brand focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
        >
          {chip.label}
          <X aria-hidden="true" className="size-4" />
        </button>
      ))}
      <button
        type="button"
        onClick={() => navigate({ page: 1, ...(state.view ? { view: state.view } : {}) })}
        className="inline-flex min-h-11 cursor-pointer items-center rounded-sm px-2 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
      >
        Clear all
      </button>
    </div>
  );
}
