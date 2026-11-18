import {
  SHOP_MAP_LIMIT,
  SHOP_SEARCH_DEFAULT_LIMIT,
  searchRuleIssues,
  shopSearchFields,
  type ShopSort,
} from '@barber/shared';

/**
 * The `/shops` URL is the whole state of the results page (spec 4.4 URL contract).
 * Parsing is forgiving: a bad value is dropped, never shown as an error.
 */
export type SearchState = {
  q?: string;
  city?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  openNow?: true;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort?: ShopSort;
  page: number;
  view?: 'map';
};

type FilterKey = Exclude<keyof SearchState, 'page' | 'view'>;

/** URL key order, so equal states always give equal URLs. */
const KEYS: FilterKey[] = [
  'q',
  'city',
  'category',
  'minPrice',
  'maxPrice',
  'minRating',
  'openNow',
  'lat',
  'lng',
  'radiusKm',
  'sort',
];

export type RawParams = URLSearchParams | Record<string, string | string[] | undefined>;

function read(params: RawParams, key: string): string | undefined {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  const first = Array.isArray(value) ? value[0] : value;
  return first === undefined || first === null || first.trim() === '' ? undefined : first;
}

export function paramsToSearchQuery(params: RawParams): SearchState {
  const state: SearchState = { page: 1 };
  const loose = state as Record<string, unknown>;
  for (const key of KEYS) {
    const raw = read(params, key);
    if (raw === undefined) continue;
    const parsed = shopSearchFields[key].safeParse(raw);
    if (parsed.success && parsed.data !== undefined) loose[key] = parsed.data;
  }
  if (state.openNow !== true) delete state.openNow;
  const page = shopSearchFields.page.safeParse(read(params, 'page') ?? '1');
  state.page = page.success ? page.data : 1;
  if (read(params, 'view') === 'map') state.view = 'map';

  // Drop whatever breaks a cross-field rule: the rest of the search still works.
  for (const issue of searchRuleIssues(state)) {
    if (issue.path === 'lat' || issue.path === 'lng') {
      delete state.lat;
      delete state.lng;
    } else if (issue.path === 'minPrice') {
      delete state.minPrice;
      delete state.maxPrice;
    } else {
      delete loose[issue.path];
    }
  }
  // A second pass catches rules that depended on a removed point (radius, distance sort).
  for (const issue of searchRuleIssues(state)) delete loose[issue.path];
  return state;
}

/** Canonical URL params: defaults dropped (page 1), keys in a fixed order. */
export function searchQueryToParams(state: SearchState): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const value = state[key];
    if (value !== undefined) params.set(key, String(value));
  }
  if (state.view === 'map') params.set('view', 'map');
  if (state.page > 1) params.set('page', String(state.page));
  return params;
}

export function hrefFor(state: SearchState): string {
  const query = searchQueryToParams(state).toString();
  return query ? `/shops?${query}` : '/shops';
}

/** Query string for `GET /api/v1/shops`: no `view`, page size by view. */
export function toApiQuery(state: SearchState): string {
  const params = searchQueryToParams({ ...state, view: undefined });
  params.delete('page');
  if (state.page > 1) params.set('page', String(state.page));
  const limit = state.view === 'map' ? SHOP_MAP_LIMIT : SHOP_SEARCH_DEFAULT_LIMIT;
  if (limit !== SHOP_SEARCH_DEFAULT_LIMIT) params.set('limit', String(limit));
  return params.toString();
}

export type SearchPatch = { [K in keyof SearchState]?: SearchState[K] | undefined };

/** New state with `patch` applied. Any filter change goes back to page 1. */
export function withFilter(state: SearchState, patch: SearchPatch): SearchState {
  const next = { ...state, page: 1 } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key];
    else next[key] = value;
  }
  const result = next as SearchState;
  // Removing the point also removes what depends on it.
  if (result.lat === undefined || result.lng === undefined) {
    delete result.lat;
    delete result.lng;
    delete result.radiusKm;
    if (result.sort === 'distance') delete result.sort;
  }
  if (result.q === undefined && result.sort === 'relevance') delete result.sort;
  return result;
}

export function withPage(state: SearchState, page: number): SearchState {
  return { ...state, page };
}

/** Filters counted on the "Filters" button (search text, sort and view are not filters). */
export function activeFilterCount(state: SearchState): number {
  let count = 0;
  if (state.city) count += 1;
  if (state.category) count += 1;
  if (state.minPrice !== undefined || state.maxPrice !== undefined) count += 1;
  if (state.minRating !== undefined) count += 1;
  if (state.openNow) count += 1;
  if (state.lat !== undefined) count += 1;
  return count;
}

export function hasAnyFilter(state: SearchState): boolean {
  return activeFilterCount(state) > 0 || state.q !== undefined;
}
