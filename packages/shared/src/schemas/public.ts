import { z } from 'zod';
import { latitudeSchema, longitudeSchema, slugSchema, uuidSchema } from './common';
import { MAX_PAGE_LIMIT } from './pagination';

/** Public browsing and search (Phase 4). */

export const SHOP_SORTS = ['relevance', 'rating', 'price_asc', 'price_desc', 'distance'] as const;
export type ShopSort = (typeof SHOP_SORTS)[number];

export const RADIUS_KM = [2, 5, 10] as const;
export const MIN_RATINGS = [3, 3.5, 4, 4.5] as const;
export const SHOP_SEARCH_DEFAULT_LIMIT = 12;
export const SHOP_MAP_LIMIT = 50;
export const FAVOURITES_MAX = 200;

const oneOf =
  (values: readonly number[]) =>
  (value: number): boolean =>
    values.includes(value);

/**
 * Every field of `GET /shops`, without the cross-field rules. The web app parses `searchParams`
 * field by field with this shape, so one bad value never hides the others.
 */
export const shopSearchFields = {
  q: z.string().trim().min(2).max(100).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  category: slugSchema.optional(),
  minPrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  minRating: z.coerce
    .number()
    .refine(oneOf(MIN_RATINGS), { message: 'Use 3, 3.5, 4 or 4.5' })
    .optional(),
  openNow: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  lat: latitudeSchema.optional(),
  lng: longitudeSchema.optional(),
  radiusKm: z.coerce.number().refine(oneOf(RADIUS_KM), { message: 'Use 2, 5 or 10' }).optional(),
  sort: z.enum(SHOP_SORTS).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(SHOP_SEARCH_DEFAULT_LIMIT),
};

type SearchShape = {
  lat?: number | undefined;
  lng?: number | undefined;
  radiusKm?: number | undefined;
  sort?: ShopSort | undefined;
  q?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
};

/** Cross-field rules, each reported on the field it belongs to. Shared with the web parser. */
export function searchRuleIssues(value: SearchShape): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const hasLat = value.lat !== undefined;
  const hasLng = value.lng !== undefined;
  if (hasLat !== hasLng)
    issues.push({ path: hasLat ? 'lng' : 'lat', message: 'Send lat and lng together' });
  const hasPoint = hasLat && hasLng;
  if (value.radiusKm !== undefined && !hasPoint) {
    issues.push({ path: 'radiusKm', message: 'radiusKm needs lat and lng' });
  }
  if (value.sort === 'distance' && !hasPoint) {
    issues.push({ path: 'sort', message: 'Distance sort needs lat and lng' });
  }
  if (value.sort === 'relevance' && value.q === undefined) {
    issues.push({ path: 'sort', message: 'Relevance sort needs a search text' });
  }
  if (
    value.minPrice !== undefined &&
    value.maxPrice !== undefined &&
    value.minPrice > value.maxPrice
  ) {
    issues.push({ path: 'minPrice', message: 'Min must be less than Max' });
  }
  return issues;
}

export const shopSearchQuerySchema = z
  .object(shopSearchFields)
  .strict()
  .superRefine((value, ctx) => {
    for (const issue of searchRuleIssues(value)) {
      ctx.addIssue({ code: 'custom', path: [issue.path], message: issue.message });
    }
  });

export type ShopSearchQuery = z.infer<typeof shopSearchQuerySchema>;

/** The sort used when the client sends none: nearest with a point, best match with text, else top rated. */
export function effectiveSort(
  query: Pick<ShopSearchQuery, 'sort' | 'lat' | 'lng' | 'q'>,
): ShopSort {
  if (query.sort) return query.sort;
  if (query.lat !== undefined && query.lng !== undefined) return 'distance';
  if (query.q !== undefined) return 'relevance';
  return 'rating';
}

export const shopSlugParamsSchema = z.object({ slug: slugSchema }).strict();
export const shopIdParamsSchema = z.object({ id: uuidSchema }).strict();
export const favouriteParamsSchema = z.object({ shopId: uuidSchema }).strict();
