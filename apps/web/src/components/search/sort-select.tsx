'use client';

import { effectiveSort, type ShopSort } from '@barber/shared';
import { useSearchNavigation } from '@/components/search/search-navigation';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { withFilter } from '@/lib/shop-search';

const LABELS: Record<ShopSort, string> = {
  relevance: 'Best match',
  rating: 'Top rated',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  distance: 'Nearest',
};

export function SortSelect() {
  const { state, navigate } = useSearchNavigation();
  const hasPoint = state.lat !== undefined && state.lng !== undefined;
  const options = (Object.keys(LABELS) as ShopSort[]).filter(
    (s) => (s !== 'relevance' || state.q !== undefined) && (s !== 'distance' || hasPoint),
  );
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="shop-sort" className="text-sm whitespace-nowrap text-muted-foreground">
        Sort by
      </label>
      <NativeSelect
        id="shop-sort"
        value={effectiveSort(state)}
        onChange={(e) => navigate(withFilter(state, { sort: e.target.value as ShopSort }))}
        className="h-11 text-base sm:text-sm"
      >
        {options.map((s) => (
          <NativeSelectOption key={s} value={s}>
            {LABELS[s]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
