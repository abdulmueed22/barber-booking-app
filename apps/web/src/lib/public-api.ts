import type {
  Category,
  CityOption,
  HelpDocument,
  ListResponse,
  Paginated,
  PublicReview,
  PublicShop,
  ShopCard,
  ShopSearchResponse,
  SitemapShop,
} from '@barber/shared';
import { cacheLife, cacheTag } from 'next/cache';
import { ApiError, apiFetch } from '@/lib/api';

/**
 * Cached server fetchers for public pages (spec 4 "Web caching pattern").
 * - Each is a `'use cache'` function: shared across visitors, revalidated every minute
 * - They throw on failure, so an error is never cached; 404 becomes `null`
 * - Callers sit inside <Suspense> after reading runtime data, so `next build` never calls the API
 */

async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function searchShops(queryString: string): Promise<ShopSearchResponse> {
  'use cache';
  cacheLife('minutes');
  cacheTag('shops');
  return apiFetch<ShopSearchResponse>(`/api/v1/shops${queryString ? `?${queryString}` : ''}`);
}

export async function getTopRatedShops(): Promise<ShopCard[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('shops');
  const result = await apiFetch<ShopSearchResponse>('/api/v1/shops?sort=rating&limit=6');
  return result.data;
}

export async function getCities(): Promise<CityOption[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('cities');
  return (await apiFetch<ListResponse<CityOption>>('/api/v1/shops/cities')).data;
}

export async function getCategories(): Promise<Category[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('categories');
  return (await apiFetch<ListResponse<Category>>('/api/v1/categories')).data;
}

/** Every public shop for `sitemap.xml` (task 11.2). */
export async function getSitemapShops(): Promise<SitemapShop[]> {
  'use cache';
  cacheLife('hours');
  cacheTag('sitemap');
  return (await apiFetch<ListResponse<SitemapShop>>('/api/v1/shops/sitemap')).data;
}

export async function getShop(slug: string): Promise<PublicShop | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('shops', `shop:${slug}`);
  return orNull(apiFetch<PublicShop>(`/api/v1/shops/${encodeURIComponent(slug)}`));
}

export async function getShopReviews(
  shopId: string,
  page: number,
): Promise<Paginated<PublicReview> | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('shops', `reviews:${shopId}`);
  return orNull(
    apiFetch<Paginated<PublicReview>>(`/api/v1/shops/${shopId}/reviews?page=${page}&limit=10`),
  );
}

/** Knowledge-base documents for /help (task 10.7): the same content the chatbot answers from. */
export async function getHelpDocs(): Promise<HelpDocument[]> {
  'use cache';
  cacheLife('minutes');
  cacheTag('help');
  return (await apiFetch<{ data: HelpDocument[] }>('/api/v1/kb/help')).data;
}
