import type { Category, CityOption } from '@barber/shared';
import { Search } from 'lucide-react';
import { connection } from 'next/server';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { getCategories, getCities } from '@/lib/public-api';

/**
 * City + service search. A plain GET form to /shops, so it works before JavaScript loads.
 * Empty values reach /shops as empty params, which it treats as absent.
 */
export function HeroSearchForm({
  cities,
  categories,
}: {
  cities: CityOption[];
  categories: Category[];
}) {
  return (
    <form
      action="/shops"
      method="get"
      role="search"
      aria-label="Find a barbershop"
      className="grid w-full max-w-3xl gap-3 rounded-xl bg-card p-4 text-card-foreground shadow-md md:grid-cols-[1fr_1fr_auto] md:items-end"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="hero-city" className="text-sm font-medium">
          City
        </label>
        <NativeSelect
          id="hero-city"
          name="city"
          defaultValue=""
          className="h-11 w-full text-base"
          wrapperClassName="w-full"
        >
          <NativeSelectOption value="">All cities</NativeSelectOption>
          {cities.map((c) => (
            <NativeSelectOption key={c.city} value={c.city}>
              {c.city} ({c.shopCount})
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="hero-service" className="text-sm font-medium">
          Service
        </label>
        <NativeSelect
          id="hero-service"
          name="category"
          defaultValue=""
          className="h-11 w-full text-base"
          wrapperClassName="w-full"
        >
          <NativeSelectOption value="">Any service</NativeSelectOption>
          {categories.map((c) => (
            <NativeSelectOption key={c.slug} value={c.slug}>
              {c.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <Button
        type="submit"
        className="h-11 cursor-pointer bg-brand px-6 text-base text-brand-foreground hover:bg-brand/90"
      >
        <Search aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}

/** Loads the options at request time. Without the API it still renders the form with "All" options. */
export async function HeroSearch() {
  await connection();
  const [cities, categories] = await Promise.all([
    getCities().catch(() => []),
    getCategories().catch(() => []),
  ]);
  return <HeroSearchForm cities={cities} categories={categories} />;
}
