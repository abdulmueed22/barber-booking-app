'use client';

import { MIN_RATINGS, type Category, type CityOption } from '@barber/shared';
import { Star } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { useSearchNavigation } from '@/components/search/search-navigation';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { withFilter, type SearchPatch, type SearchState } from '@/lib/shop-search';

export type FilterOptions = { categories: Category[]; cities: CityOption[] };

const groupTitle = 'mb-2 text-sm font-semibold';
const optionRow =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm transition-colors duration-150 hover:bg-accent motion-reduce:transition-none';

const toNumber = (value: string): number | undefined => {
  if (value.trim() === '') return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : Number.NaN;
};

/** Min/Max price, applied on blur or Enter. An invalid pair shows an error and changes nothing. */
function PriceRange({
  value,
  onChange,
}: {
  value: SearchState;
  onChange: (patch: SearchPatch) => void;
}) {
  const id = useId();
  const [min, setMin] = useState(value.minPrice?.toString() ?? '');
  const [max, setMax] = useState(value.maxPrice?.toString() ?? '');
  const [error, setError] = useState<string | null>(null);
  // Follow outside changes (a removed chip, Clear all) without an effect.
  const [seen, setSeen] = useState({ min: value.minPrice, max: value.maxPrice });
  if (seen.min !== value.minPrice || seen.max !== value.maxPrice) {
    setSeen({ min: value.minPrice, max: value.maxPrice });
    setMin(value.minPrice?.toString() ?? '');
    setMax(value.maxPrice?.toString() ?? '');
    setError(null);
  }

  const apply = () => {
    const minPrice = toNumber(min);
    const maxPrice = toNumber(max);
    if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) {
      setError('Use whole rupees, like 500');
      return;
    }
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      setError('Min must be less than Max');
      return;
    }
    setError(null);
    if (minPrice !== value.minPrice || maxPrice !== value.maxPrice)
      onChange({ minPrice, maxPrice });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      apply();
    }
  };
  const errorId = `${id}-error`;
  return (
    <fieldset>
      <legend className={groupTitle}>Price (PKR)</legend>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ['Min', min, setMin],
            ['Max', max, setMax],
          ] as const
        ).map(([label, current, set]) => (
          <div key={label} className="flex flex-col gap-1">
            <label htmlFor={`${id}-${label}`} className="text-xs text-muted-foreground">
              {label}
            </label>
            <Input
              id={`${id}-${label}`}
              inputMode="numeric"
              autoComplete="off"
              value={current}
              onChange={(e) => set(e.target.value)}
              onBlur={apply}
              onKeyDown={onKeyDown}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="h-11 text-base tabular-nums"
            />
          </div>
        ))}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-destructive-text">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * The filter controls, controlled by `value`. Not a submitted form, so it deliberately skips
 * React Hook Form (spec 4.4); each value is one field of `shopSearchQuerySchema`.
 */
export function FilterFields({
  value,
  onChange,
  options,
}: {
  value: SearchState;
  onChange: (patch: SearchPatch) => void;
  options: FilterOptions;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className={groupTitle}>Service</legend>
        <RadioGroup
          value={value.category ?? ''}
          onValueChange={(v) => onChange({ category: v === '' ? undefined : v })}
          className="gap-0"
        >
          {[{ slug: '', name: 'All services' }, ...options.categories].map((c) => (
            <label key={c.slug || 'all'} htmlFor={`${id}-cat-${c.slug}`} className={optionRow}>
              <RadioGroupItem id={`${id}-cat-${c.slug}`} value={c.slug} />
              {c.name}
            </label>
          ))}
        </RadioGroup>
      </fieldset>

      <PriceRange value={value} onChange={onChange} />

      <fieldset>
        <legend className={groupTitle}>Rating</legend>
        <RadioGroup
          value={value.minRating?.toString() ?? ''}
          onValueChange={(v) => onChange({ minRating: v === '' ? undefined : Number(v) })}
          className="gap-0"
        >
          {[
            { v: '', label: 'Any' },
            ...MIN_RATINGS.map((r) => ({ v: String(r), label: `${r}+` })),
          ].map((r) => (
            <label key={r.v || 'any'} htmlFor={`${id}-rating-${r.v}`} className={optionRow}>
              <RadioGroupItem id={`${id}-rating-${r.v}`} value={r.v} />
              {r.v !== '' && <Star aria-hidden="true" className="size-4 fill-brand text-brand" />}
              {r.label}
            </label>
          ))}
        </RadioGroup>
      </fieldset>

      <label htmlFor={`${id}-open`} className={`${optionRow} justify-between font-semibold`}>
        Open now
        <Switch
          id={`${id}-open`}
          checked={value.openNow === true}
          onCheckedChange={(checked) => onChange({ openNow: checked ? true : undefined })}
        />
      </label>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-city`} className="text-sm font-semibold">
          City
        </label>
        <NativeSelect
          id={`${id}-city`}
          value={value.city ?? ''}
          onChange={(e) => onChange({ city: e.target.value === '' ? undefined : e.target.value })}
          className="h-11 w-full text-base"
          wrapperClassName="w-full"
        >
          <NativeSelectOption value="">All cities</NativeSelectOption>
          {options.cities.map((c) => (
            <NativeSelectOption key={c.city} value={c.city}>
              {c.city} ({c.shopCount})
            </NativeSelectOption>
          ))}
          {value.city && !options.cities.some((c) => c.city === value.city) && (
            <NativeSelectOption value={value.city}>{value.city}</NativeSelectOption>
          )}
        </NativeSelect>
      </div>
    </div>
  );
}

/** Desktop sidebar: every change goes to the URL at once. */
export function FilterPanel({ options }: { options: FilterOptions }) {
  const { state, navigate } = useSearchNavigation();
  return (
    <section aria-labelledby="filters-heading">
      <h2 id="filters-heading" className="mb-4 font-heading text-lg font-semibold">
        Filters
      </h2>
      <FilterFields
        value={state}
        onChange={(patch) => navigate(withFilter(state, patch))}
        options={options}
      />
    </section>
  );
}
