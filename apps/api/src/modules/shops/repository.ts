import type { MyShop, ShopHoursDay, ShopPhoto, UpdateShopBody } from '@barber/shared';
import { and, asc, count, eq, like, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import {
  services,
  shopHours,
  shopPhotos,
  shops,
  staff,
  staffServices,
  users,
} from '../../db/schema';

/** Every shop column the owner may see. Public ids and `indexed_at` are left out. */
const shopColumns = {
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
  status: shops.status,
  rejectReason: shops.rejectReason,
  submittedAt: shops.submittedAt,
  approvedAt: shops.approvedAt,
  autoConfirm: shops.autoConfirm,
  minNoticeMin: shops.minNoticeMin,
  maxDaysAhead: shops.maxDaysAhead,
  timezone: shops.timezone,
  avgRating: shops.avgRating,
  reviewCount: shops.reviewCount,
};

export async function findShopRowByOwner(db: DbOrTx, ownerId: string) {
  const [row] = await db.select(shopColumns).from(shops).where(eq(shops.ownerId, ownerId)).limit(1);
  return row;
}

export type ShopRow = NonNullable<Awaited<ReturnType<typeof findShopRowByOwner>>>;

export async function shopIdByOwner(db: DbOrTx, ownerId: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(eq(shops.ownerId, ownerId))
    .limit(1);
  return row?.id;
}

export async function ownerName(db: DbOrTx, userId: string): Promise<string> {
  const [row] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId));
  if (!row) throw new Error('Owner user not found');
  return row.name;
}

/** Slugs equal to `base` or `base-…`. Slugs only hold [a-z0-9-], so LIKE needs no escaping. */
export async function slugsLike(db: DbOrTx, base: string): Promise<string[]> {
  const rows = await db
    .select({ slug: shops.slug })
    .from(shops)
    .where(or(eq(shops.slug, base), like(shops.slug, `${base}-%`)));
  return rows.map((r) => r.slug);
}

export async function insertShop(
  db: DbOrTx,
  shop: { ownerId: string; name: string; slug: string; description?: string; phone: string },
): Promise<string> {
  const [row] = await db
    .insert(shops)
    .values({ ...shop, status: 'pending', timezone: 'Asia/Karachi' })
    .returning({ id: shops.id });
  if (!row) throw new Error('insertShop returned no row');
  return row.id;
}

export async function insertOwnerStaff(
  db: DbOrTx,
  row: { shopId: string; userId: string; name: string },
): Promise<void> {
  await db.insert(staff).values({ ...row, isActive: true });
}

/** Monday–Saturday 10:00–20:00, Sunday closed (spec 3.2 rule 2). */
export const DEFAULT_HOURS: readonly ShopHoursDay[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
  weekday === 0
    ? { weekday, isClosed: true, opensAt: null, closesAt: null }
    : { weekday, isClosed: false, opensAt: '10:00', closesAt: '20:00' },
);

export async function insertDefaultHours(db: DbOrTx, shopId: string): Promise<void> {
  await db.insert(shopHours).values(DEFAULT_HOURS.map((h) => ({ ...h, shopId })));
}

export async function updateShop(
  db: DbOrTx,
  shopId: string,
  patch: Partial<typeof shops.$inferInsert> | UpdateShopBody,
): Promise<void> {
  const values: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) values[key] = value;
  }
  if (Object.keys(values).length === 0) return;
  await db.update(shops).set(values).where(eq(shops.id, shopId));
}

/** `time` columns come back as `HH:mm:ss`. */
const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

export async function listHours(db: DbOrTx, shopId: string): Promise<ShopHoursDay[]> {
  const rows = await db
    .select({
      weekday: shopHours.weekday,
      isClosed: shopHours.isClosed,
      opensAt: shopHours.opensAt,
      closesAt: shopHours.closesAt,
    })
    .from(shopHours)
    .where(eq(shopHours.shopId, shopId))
    .orderBy(asc(shopHours.weekday));
  return rows.map((r) => ({ ...r, opensAt: hhmm(r.opensAt), closesAt: hhmm(r.closesAt) }));
}

export async function listPhotos(db: DbOrTx, shopId: string): Promise<ShopPhoto[]> {
  return db
    .select({
      id: shopPhotos.id,
      url: shopPhotos.url,
      sortOrder: shopPhotos.sortOrder,
      isHidden: shopPhotos.isHidden,
    })
    .from(shopPhotos)
    .where(eq(shopPhotos.shopId, shopId))
    .orderBy(asc(shopPhotos.sortOrder), asc(shopPhotos.createdAt));
}

export async function countActive(db: DbOrTx, shopId: string): Promise<MyShop['counts']> {
  const [svc] = await db
    .select({ n: count() })
    .from(services)
    .where(and(eq(services.shopId, shopId), eq(services.isActive, true)));
  const [st] = await db
    .select({ n: count() })
    .from(staff)
    .where(and(eq(staff.shopId, shopId), eq(staff.isActive, true)));
  return { activeServices: svc?.n ?? 0, activeStaff: st?.n ?? 0 };
}

/** Fields the submit check reads, locked until the transaction ends. */
export async function lockShopForSubmit(db: DbOrTx, shopId: string) {
  const [row] = await db
    .select({
      status: shops.status,
      submittedAt: shops.submittedAt,
      phone: shops.phone,
      address: shops.address,
      city: shops.city,
      lat: shops.lat,
      lng: shops.lng,
    })
    .from(shops)
    .where(eq(shops.id, shopId))
    .for('update');
  if (!row) throw new Error('Shop disappeared during submit');
  return row;
}

export async function hasOpenDay(db: DbOrTx, shopId: string): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(shopHours)
    .where(and(eq(shopHours.shopId, shopId), eq(shopHours.isClosed, false)));
  return (row?.n ?? 0) > 0;
}

/** At least one active service that at least one active staff member offers. */
export async function hasBookableService(db: DbOrTx, shopId: string): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(services)
    .innerJoin(staffServices, eq(staffServices.serviceId, services.id))
    .innerJoin(staff, eq(staff.id, staffServices.staffId))
    .where(and(eq(services.shopId, shopId), eq(services.isActive, true), eq(staff.isActive, true)));
  return (row?.n ?? 0) > 0;
}

export async function markSubmitted(db: DbOrTx, shopId: string): Promise<void> {
  await db
    .update(shops)
    .set({ status: 'pending', submittedAt: sql`now()`, rejectReason: null })
    .where(eq(shops.id, shopId));
}

export function toMyShop(
  row: ShopRow,
  hours: ShopHoursDay[],
  photos: ShopPhoto[],
  counts: MyShop['counts'],
): MyShop {
  return {
    ...row,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    hours,
    photos,
    counts,
  };
}
