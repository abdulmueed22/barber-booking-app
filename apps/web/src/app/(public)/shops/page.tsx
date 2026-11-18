import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResultsMap } from '@/components/map/results-map';
import { ActiveFilters } from '@/components/search/active-filters';
import { FilterPanel } from '@/components/search/filter-panel';
import { FilterSheet } from '@/components/search/filter-sheet';
import { NoResults, PageNotFound } from '@/components/search/no-results';
import { ResultsPagination } from '@/components/search/results-pagination';
import { SearchBar } from '@/components/search/search-bar';
import { PendingRegion, SearchNavigationProvider } from '@/components/search/search-navigation';
import { NearMeControl } from '@/components/search/near-me-control';
import { SortSelect } from '@/components/search/sort-select';
import { ViewToggle } from '@/components/search/view-toggle';
import { FavouriteButton } from '@/components/shop/favourite-button';
import { ShopCard } from '@/components/shop/shop-card';
import { ShopsLoading } from './shops-loading';
import { getCategories, getCities, searchShops } from '@/lib/public-api';
import {
  hrefFor,
  paramsToSearchQuery,
  toApiQuery,
  withPage,
  type SearchState,
} from '@/lib/shop-search';

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const DESCRIPTION = 'Compare prices, ratings and open hours, then book online.';

/** Title from the filters; filter permutations other than city/category are not indexed. */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const state = paramsToSearchQuery(await searchParams);
  const categories = state.category ? await getCategories().catch(() => []) : [];
  const categoryName = categories.find((c) => c.slug === state.category)?.name;
  let title = 'Find a barber';
  if (state.q) title = `Search: ${state.q}`;
  else if (categoryName && state.city) title = `${categoryName} in ${state.city}`;
  else if (state.city) title = `Barbershops in ${state.city}`;
  else if (categoryName) title = `${categoryName} barbershops`;
  const indexable =
    state.q === undefined &&
    state.minPrice === undefined &&
    state.maxPrice === undefined &&
    state.minRating === undefined &&
    state.openNow === undefined &&
    state.lat === undefined &&
    state.sort === undefined &&
    state.page === 1 &&
    state.view === undefined;
  return {
    title,
    description: DESCRIPTION,
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
  };
}

export default function ShopsPage({ searchParams }: PageProps) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <Suspense fallback={<ShopsLoading />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: PageProps) {
  const state = paramsToSearchQuery(await searchParams);
  const [result, categories, cities] = await Promise.all([
    searchShops(toApiQuery(state)),
    getCategories().catch(() => []),
    getCities().catch(() => []),
  ]);
  const options = { categories, cities };
  const totalPages = Math.max(1, Math.ceil(result.meta.total / result.meta.limit));
  const pageHref = (page: number) => hrefFor(withPage(state, page));

  return (
    <SearchNavigationProvider state={state}>
      <SearchBar state={state} />
      <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-20">
            <FilterPanel options={options} />
          </div>
        </aside>
        <div className="flex min-w-0 flex-col gap-5">
          <ResultsHeader state={state} total={result.meta.total} shown={result.data.length} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-start gap-2">
              <div className="lg:hidden">
                <FilterSheet options={options} />
              </div>
              <NearMeControl />
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <ViewToggle />
              <SortSelect />
            </div>
          </div>
          <ActiveFilters categories={categories} />
          <PendingRegion>
            <ResultsBody state={state} result={result.data} total={result.meta.total} />
          </PendingRegion>
          {result.data.length > 0 && (
            <ResultsPagination page={state.page} totalPages={totalPages} hrefFor={pageHref} />
          )}
        </div>
      </div>
    </SearchNavigationProvider>
  );
}

function ResultsHeader({
  state,
  total,
  shown,
}: {
  state: SearchState;
  total: number;
  shown: number;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="font-heading text-3xl font-semibold">
        Barbershops{state.city ? ` in ${state.city}` : ''}
      </h1>
      <p aria-live="polite" className="text-muted-foreground tabular-nums">
        {total === 1 ? '1 shop found' : `${total} shops found`}
        {state.view === 'map' && shown < total && ` · showing ${shown} of ${total} on the map`}
      </p>
    </div>
  );
}

function ResultsBody({
  state,
  result,
  total,
}: {
  state: SearchState;
  result: Awaited<ReturnType<typeof searchShops>>['data'];
  total: number;
}) {
  if (result.length === 0 && total > 0) {
    return <PageNotFound firstPage={hrefFor(withPage(state, 1))} />;
  }
  if (result.length === 0) return <NoResults state={state} />;
  if (state.view === 'map') {
    const center =
      state.lat !== undefined && state.lng !== undefined
        ? { lat: state.lat, lng: state.lng, radiusKm: state.radiusKm }
        : null;
    return <ResultsMap shops={result} center={center} />;
  }
  return (
    <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {result.map((shop, index) => (
        <li key={shop.id}>
          <ShopCard
            shop={shop}
            headingLevel="h2"
            eager={index < 2}
            action={<FavouriteButton shopId={shop.id} shopName={shop.name} />}
          />
        </li>
      ))}
    </ul>
  );
}
