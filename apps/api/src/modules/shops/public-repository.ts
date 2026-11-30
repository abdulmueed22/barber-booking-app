import {
  effectiveSort,
  type CityOption,
  type PublicReview,
  type PublicService,
  type PublicStaff,
  type ShopCard,
  type ShopClosure,
  type ShopSearchQuery,
  type ShopSort,
} from '@barber/shared';
import { and, asc, desc, eq, gt, isNull, lt, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import {
  categories,
  cities,
  reviews,
  services,
  shopPhotos,
  shops,
  staff,
  staffServices,
  timeOff,
  users,
} from '../../db/schema';

/**
 * Public read side of shops (Phase 4). Every query goes through the visibility rule:
 * `status = 'approved'` and an active owner (spec 4 shared contracts).
 */

/** Raw-SQL visibility rule for the search query (alias `s` for shops, `u` for the owner). */
const PUBLIC_WHERE = sql`s.status = 'approved' AND u.is_active = true`;

/** Drizzle visibility rule; join `users` on the owner first. */
export const publicShopWhere = and(eq(shops.status, 'approved'), eq(users.isActive, true));

/** The sitemap protocol allows 50,000 URLs per file. */
export const SITEMAP_MAX_SHOPS = 50_000;

/** Slug and last change of every public shop, by slug (task 11.2). */
export async function listSitemapShops(db: DbOrTx): Promise<{ slug: string; updatedAt: Date }[]> {
  return db
    .select({ slug: shops.slug, updatedAt: shops.updatedAt })
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(publicShopWhere)
    .orderBy(asc(shops.slug))
    .limit(SITEMAP_MAX_SHOPS);
}

/** Active service with at least one active staff member offering it (alias `sv`). */
const BOOKABLE = sql`sv.is_active = true AND EXISTS (
  SELECT 1 FROM staff_services ss JOIN staff st ON st.id = ss.staff_id
  WHERE ss.service_id = sv.id AND st.is_active = true)`;

const tsParam = (now: Date) => sql`${now.toISOString()}::timestamptz`;

/** SQL twin of `openStatus().isOpen` (alias `s`). */
function openNowSql(now: Date): SQL {
  const local = sql`(${tsParam(now)} AT TIME ZONE s.timezone)`;
  return sql`(EXISTS (
      SELECT 1 FROM shop_hours h
      WHERE h.shop_id = s.id AND h.is_closed = false
        AND h.weekday = extract(dow FROM ${local})::int
        AND ${local}::time >= h.opens_at AND ${local}::time < h.closes_at)
    AND NOT EXISTS (
      SELECT 1 FROM time_off t
      WHERE t.shop_id = s.id AND t.staff_id IS NULL
        AND t.starts_at <= ${tsParam(now)} AND t.ends_at > ${tsParam(now)}))`;
}

/** Haversine distance in km from (lat, lng) to the shop (alias `s`). */
function distanceSql(lat: number, lng: number): SQL {
  return sql`(6371 * 2 * asin(sqrt(
    power(sin(radians(s.lat - ${lat}) / 2), 2)
    + cos(radians(${lat})) * cos(radians(s.lat)) * power(sin(radians(s.lng - ${lng}) / 2), 2))))`;
}

/** Escapes LIKE wildcards so user text matches literally (default escape character is `\`). */
export const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

function categoryFilter(slug: string | undefined): SQL {
  return slug === undefined
    ? sql``
    : sql` AND sv.category_id IN (SELECT c.id FROM categories c WHERE c.slug = ${slug})`;
}

/** `WITH f AS (...)`: every public shop that matches the filters, with the computed card fields. */
function filteredShops(query: ShopSearchQuery, now: Date): SQL {
  const where: SQL[] = [PUBLIC_WHERE];
  const hasPoint = query.lat !== undefined && query.lng !== undefined;

  if (query.q !== undefined) {
    const like = `%${escapeLike(query.q)}%`;
    where.push(sql`(s.name ILIKE ${like} OR s.area ILIKE ${like} OR s.city ILIKE ${like}
      OR word_similarity(${query.q}, s.name) > 0.4)`);
  }
  if (query.city !== undefined) where.push(sql`lower(s.city) = lower(${query.city})`);
  if (query.minRating !== undefined) where.push(sql`s.avg_rating >= ${query.minRating}`);
  if (query.openNow === true) where.push(openNowSql(now));

  const needsService =
    query.category !== undefined || query.minPrice !== undefined || query.maxPrice !== undefined;
  if (needsService) {
    const priceMin = query.minPrice === undefined ? sql`` : sql` AND sv.price >= ${query.minPrice}`;
    const priceMax = query.maxPrice === undefined ? sql`` : sql` AND sv.price <= ${query.maxPrice}`;
    where.push(sql`EXISTS (SELECT 1 FROM services sv WHERE sv.shop_id = s.id AND ${BOOKABLE}
      ${categoryFilter(query.category)}${priceMin}${priceMax})`);
  }

  let distance = sql`NULL::double precision`;
  if (hasPoint) {
    const lat = query.lat!;
    const lng = query.lng!;
    distance = distanceSql(lat, lng);
    where.push(sql`s.lat IS NOT NULL AND s.lng IS NOT NULL`);
    if (query.radiusKm !== undefined) {
      const dLat = query.radiusKm / 111.32;
      const dLng = query.radiusKm / (111.32 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
      where.push(sql`s.lat BETWEEN ${lat - dLat} AND ${lat + dLat}
        AND s.lng BETWEEN ${lng - dLng} AND ${lng + dLng}
        AND ${distance} <= ${query.radiusKm}`);
    }
  }

  const score =
    query.q === undefined
      ? sql`0::real`
      : sql`greatest(word_similarity(${query.q}, s.name),
          similarity(${query.q}, coalesce(s.area, '')), similarity(${query.q}, coalesce(s.city, '')))`;

  return sql`WITH f AS (
    SELECT s.id, s.slug, s.name, s.city, s.area, s.cover_url, s.logo_url, s.avg_rating, s.review_count,
      s.lat, s.lng,
      (SELECT min(sv.price) FROM services sv
        WHERE sv.shop_id = s.id AND ${BOOKABLE}${categoryFilter(query.category)}) AS min_price,
      ${openNowSql(now)} AS is_open_now,
      ${distance} AS distance_km,
      ${score} AS score,
      ARRAY(SELECT c.name FROM categories c
        WHERE c.id IN (SELECT sv.category_id FROM services sv WHERE sv.shop_id = s.id AND ${BOOKABLE})
        ORDER BY c.sort_order, c.name) AS categories
    FROM shops s JOIN users u ON u.id = s.owner_id
    WHERE ${sql.join(where, sql` AND `)})`;
}

const TIE_BREAK = sql`review_count DESC, name ASC, id ASC`;

function orderBy(sort: ShopSort): SQL {
  switch (sort) {
    case 'price_asc':
      return sql`min_price ASC NULLS LAST, ${TIE_BREAK}`;
    case 'price_desc':
      return sql`min_price DESC NULLS LAST, ${TIE_BREAK}`;
    case 'distance':
      return sql`distance_km ASC, ${TIE_BREAK}`;
    case 'relevance':
      return sql`score DESC, avg_rating DESC, ${TIE_BREAK}`;
    default:
      return sql`avg_rating DESC, ${TIE_BREAK}`;
  }
}

type CardRow = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  area: string | null;
  cover_url: string | null;
  logo_url: string | null;
  avg_rating: string | number;
  review_count: number;
  lat: string | number | null;
  lng: string | number | null;
  min_price: string | number | null;
  is_open_now: boolean;
  distance_km: string | number | null;
  categories: string[];
};

const num = (value: string | number | null): number | null =>
  value === null ? null : Number(value);

function toCard(row: CardRow): ShopCard {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: row.city,
    area: row.area,
    coverUrl: row.cover_url,
    logoUrl: row.logo_url,
    avgRating: Number(row.avg_rating),
    reviewCount: Number(row.review_count),
    minPrice: num(row.min_price),
    isOpenNow: row.is_open_now === true,
    distanceKm: row.distance_km === null ? null : Math.round(Number(row.distance_km) * 100) / 100,
    lat: num(row.lat),
    lng: num(row.lng),
    categories: row.categories ?? [],
  };
}

export async function searchShops(
  db: DbOrTx,
  query: ShopSearchQuery,
  now: Date = new Date(),
): Promise<{ data: ShopCard[]; total: number; sort: ShopSort }> {
  const sort = effectiveSort(query);
  const cte = filteredShops(query, now);
  const offset = (query.page - 1) * query.limit;
  const [countResult, rowsResult] = await Promise.all([
    db.execute(sql`${cte} SELECT count(*)::int AS total FROM f`),
    db.execute(
      sql`${cte} SELECT * FROM f ORDER BY ${orderBy(sort)} LIMIT ${query.limit} OFFSET ${offset}`,
    ),
  ]);
  const total = Number((countResult.rows[0] as { total: number } | undefined)?.total ?? 0);
  return { data: (rowsResult.rows as CardRow[]).map(toCard), total, sort };
}

/** Cards for these shop ids (public ones only), in the given order. Used by favourites. */
export async function cardsByIds(
  db: DbOrTx,
  ids: string[],
  now: Date = new Date(),
): Promise<ShopCard[]> {
  if (ids.length === 0) return [];
  const result = await db.execute(sql`
    SELECT s.id, s.slug, s.name, s.city, s.area, s.cover_url, s.logo_url, s.avg_rating, s.review_count,
      s.lat, s.lng,
      (SELECT min(sv.price) FROM services sv WHERE sv.shop_id = s.id AND ${BOOKABLE}) AS min_price,
      ${openNowSql(now)} AS is_open_now,
      NULL::double precision AS distance_km,
      ARRAY(SELECT c.name FROM categories c
        WHERE c.id IN (SELECT sv.category_id FROM services sv WHERE sv.shop_id = s.id AND ${BOOKABLE})
        ORDER BY c.sort_order, c.name) AS categories
    FROM shops s JOIN users u ON u.id = s.owner_id
    WHERE ${PUBLIC_WHERE} AND s.id IN (${sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})`);
  const byId = new Map((result.rows as CardRow[]).map((r) => [r.id, toCard(r)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/**
 * The city filter list (task 9.7): active rows of `cities` with at least one public shop, matched to the shops'
 * free-text city case-insensitively. Admin sort order first, then busiest. A shop in an unlisted city stays
 * searchable by its city text.
 */
export async function listPublicCities(db: DbOrTx): Promise<CityOption[]> {
  const shopCount = sql<number>`count(${shops.id})::int`;
  const rows = await db
    .select({ city: cities.name, shopCount })
    .from(cities)
    .innerJoin(shops, sql`lower(trim(${shops.city})) = lower(${cities.name})`)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(and(eq(cities.isActive, true), publicShopWhere))
    .groupBy(cities.id, cities.name, cities.sortOrder)
    .orderBy(asc(cities.sortOrder), desc(shopCount), asc(cities.name));
  return rows.map((r) => ({ city: r.city, shopCount: Number(r.shopCount) }));
}

/** The public shop row for a slug or id, or undefined when it does not exist or is not public. */
export async function findPublicShop(db: DbOrTx, by: { slug: string } | { id: string }) {
  const [row] = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      description: shops.description,
      phone: shops.phone,
      address: shops.address,
      city: shops.city,
      area: shops.area,
      lat: shops.lat,
      lng: shops.lng,
      logoUrl: shops.logoUrl,
      coverUrl: shops.coverUrl,
      avgRating: shops.avgRating,
      reviewCount: shops.reviewCount,
      timezone: shops.timezone,
      minNoticeMin: shops.minNoticeMin,
      maxDaysAhead: shops.maxDaysAhead,
      autoConfirm: shops.autoConfirm,
    })
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(and(publicShopWhere, 'slug' in by ? eq(shops.slug, by.slug) : eq(shops.id, by.id)))
    .limit(1);
  return row;
}

export async function isPublicShop(db: DbOrTx, shopId: string): Promise<boolean> {
  return (await findPublicShop(db, { id: shopId })) !== undefined;
}

/** Shop-wide time off that ends after `now` and starts within the next 14 days. */
export async function listClosures(db: DbOrTx, shopId: string, now: Date): Promise<ShopClosure[]> {
  const until = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const rows = await db
    .select({ startsAt: timeOff.startsAt, endsAt: timeOff.endsAt, reason: timeOff.reason })
    .from(timeOff)
    .where(
      and(
        eq(timeOff.shopId, shopId),
        isNull(timeOff.staffId),
        gt(timeOff.endsAt, now),
        lt(timeOff.startsAt, until),
      ),
    )
    .orderBy(asc(timeOff.startsAt));
  return rows.map((r) => ({
    startsAt: new Date(r.startsAt).toISOString(),
    endsAt: new Date(r.endsAt).toISOString(),
    reason: r.reason,
  }));
}

export async function listVisiblePhotos(db: DbOrTx, shopId: string) {
  return db
    .select({ id: shopPhotos.id, url: shopPhotos.url })
    .from(shopPhotos)
    .where(and(eq(shopPhotos.shopId, shopId), eq(shopPhotos.isHidden, false)))
    .orderBy(asc(shopPhotos.sortOrder), asc(shopPhotos.createdAt));
}

/** Bookable services with the ids of active staff who offer them. */
export async function listPublicServices(db: DbOrTx, shopId: string): Promise<PublicService[]> {
  const rows = await db
    .select({
      id: services.id,
      name: services.name,
      description: services.description,
      durationMin: services.durationMin,
      price: services.price,
      categoryId: services.categoryId,
      categoryName: categories.name,
      staffIds: sql<string[]>`array_agg(${staff.id} ORDER BY ${staff.name})`,
    })
    .from(services)
    .innerJoin(staffServices, eq(staffServices.serviceId, services.id))
    .innerJoin(staff, and(eq(staff.id, staffServices.staffId), eq(staff.isActive, true)))
    .leftJoin(categories, eq(categories.id, services.categoryId))
    .where(and(eq(services.shopId, shopId), eq(services.isActive, true)))
    .groupBy(services.id, categories.id)
    .orderBy(
      sql`${categories.sortOrder} ASC NULLS LAST`,
      asc(services.sortOrder),
      asc(services.name),
    );
  return rows.map((r) => ({ ...r, price: Number(r.price), staffIds: r.staffIds ?? [] }));
}

/** Active staff, owner first, with the ids of the bookable services each offers. */
export async function listPublicStaff(db: DbOrTx, shopId: string): Promise<PublicStaff[]> {
  const rows = await db
    .select({
      id: staff.id,
      name: staff.name,
      photoUrl: staff.photoUrl,
      isOwner: sql<boolean>`${staff.userId} IS NOT NULL`,
      serviceIds: sql<
        string[]
      >`coalesce(array_agg(${services.id}) FILTER (WHERE ${services.id} IS NOT NULL), '{}')`,
    })
    .from(staff)
    .leftJoin(staffServices, eq(staffServices.staffId, staff.id))
    .leftJoin(services, and(eq(services.id, staffServices.serviceId), eq(services.isActive, true)))
    .where(and(eq(staff.shopId, shopId), eq(staff.isActive, true)))
    .groupBy(staff.id)
    .orderBy(sql`${staff.userId} IS NULL`, asc(staff.name));
  return rows.map(({ isOwner: _isOwner, ...r }) => ({ ...r, serviceIds: r.serviceIds ?? [] }));
}

export async function listPublicReviews(
  db: DbOrTx,
  shopId: string,
  page: { page: number; limit: number },
): Promise<{
  data: (Omit<PublicReview, 'authorName'> & { customerName: string })[];
  total: number;
}> {
  const visible = and(eq(reviews.shopId, shopId), eq(reviews.isHidden, false));
  const [rows, [count]] = await Promise.all([
    db
      .select({
        id: reviews.id,
        rating: reviews.rating,
        comment: reviews.comment,
        customerName: users.name,
        createdAt: reviews.createdAt,
        barberReply: reviews.barberReply,
        barberRepliedAt: reviews.barberRepliedAt,
      })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.customerId))
      .where(visible)
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(page.limit)
      .offset((page.page - 1) * page.limit),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(reviews)
      .where(visible),
  ]);
  return {
    data: rows.map((r) => ({
      ...r,
      createdAt: new Date(r.createdAt).toISOString(),
      barberRepliedAt: r.barberRepliedAt ? new Date(r.barberRepliedAt).toISOString() : null,
    })),
    total: Number(count?.total ?? 0),
  };
}
