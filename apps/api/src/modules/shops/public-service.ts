import {
  openStatus,
  type CityOption,
  type Paginated,
  type PaginationQuery,
  type PublicReview,
  type PublicShop,
  type ShopSearchQuery,
  type ShopSearchResponse,
  type SitemapShop,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { notFound } from '../../lib/errors';
import { authorName } from './author-name';
import {
  findPublicShop,
  listClosures,
  listPublicCities,
  listPublicReviews,
  listPublicServices,
  listPublicStaff,
  listSitemapShops,
  listVisiblePhotos,
  searchShops,
} from './public-repository';
import { listHours } from './repository';

const shopNotFound = () => notFound('Shop not found');

export function createPublicShopService({
  db,
  now = () => new Date(),
}: {
  db: Db;
  now?: () => Date;
}) {
  async function search(query: ShopSearchQuery): Promise<ShopSearchResponse> {
    const { data, total, sort } = await searchShops(db, query, now());
    return { data, meta: { page: query.page, limit: query.limit, total, sort } };
  }

  async function cities(): Promise<{ data: CityOption[] }> {
    return { data: await listPublicCities(db) };
  }

  async function sitemap(): Promise<{ data: SitemapShop[] }> {
    const rows = await listSitemapShops(db);
    return { data: rows.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() })) };
  }

  async function profile(slug: string): Promise<PublicShop> {
    const found = await findPublicShop(db, { slug });
    if (!found) throw shopNotFound();
    const { minNoticeMin, maxDaysAhead, autoConfirm, ...shop } = found;
    const at = now();
    const [hours, closures, photos, services, staff] = await Promise.all([
      listHours(db, shop.id),
      listClosures(db, shop.id, at),
      listVisiblePhotos(db, shop.id),
      listPublicServices(db, shop.id),
      listPublicStaff(db, shop.id),
    ]);
    return {
      ...shop,
      lat: shop.lat ?? null,
      lng: shop.lng ?? null,
      avgRating: Number(shop.avgRating),
      reviewCount: Number(shop.reviewCount),
      bookingRules: { minNoticeMin, maxDaysAhead, autoConfirm },
      isOpenNow: openStatus(hours, closures, shop.timezone, at).isOpen,
      hours,
      closures,
      photos,
      services,
      staff,
    };
  }

  async function reviews(shopId: string, page: PaginationQuery): Promise<Paginated<PublicReview>> {
    const shop = await findPublicShop(db, { id: shopId });
    if (!shop) throw shopNotFound();
    const { data, total } = await listPublicReviews(db, shop.id, page);
    return {
      data: data.map(({ customerName, ...review }) => ({
        ...review,
        authorName: authorName(customerName),
      })),
      meta: { page: page.page, limit: page.limit, total },
    };
  }

  return { search, cities, sitemap, profile, reviews };
}

export type PublicShopService = ReturnType<typeof createPublicShopService>;
