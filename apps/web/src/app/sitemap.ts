import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { getSitemapShops } from '@/lib/public-api';
import { siteUrl } from '@/lib/site-url';

const STATIC_PATHS = ['/', '/shops', '/help', '/about', '/contact', '/terms', '/privacy'] as const;

/**
 * `sitemap.xml` (task 11.2, NFR-09): the public pages plus every public shop. `connection()` makes it render at
 * request time, so `next build` never calls the API. If the API is down crawlers still get the static pages.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = siteUrl();
  const pages: MetadataRoute.Sitemap = STATIC_PATHS.map((path) => ({
    url: `${base}${path === '/' ? '' : path}`,
    changeFrequency: path === '/' || path === '/shops' ? 'daily' : 'monthly',
    priority: path === '/' ? 1 : 0.6,
  }));
  try {
    const shops = await getSitemapShops();
    return [
      ...pages,
      ...shops.map((shop) => ({
        url: `${base}/shops/${encodeURIComponent(shop.slug)}`,
        lastModified: shop.updatedAt,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      })),
    ];
  } catch (error) {
    console.error('sitemap_shops_failed', error instanceof Error ? error.name : typeof error);
    return pages;
  }
}
