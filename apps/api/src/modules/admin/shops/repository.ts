import type {
  AdminShopCounts,
  AdminShopDetail,
  AdminShopListItem,
  AdminShopListQuery,
  ShopStatus,
} from '@barber/shared';
import { and, asc, desc, eq, ilike, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx, DbTx } from '../../../db/client';
import {
  bookings,
  categories,
  services,
  shopPhotos,
  shops,
  staff,
  staffServices,
  users,
} from '../../../db/schema';
import { listHours } from '../../shops/repository';
import { containsPattern } from '../search';

const listColumns = {
  id: shops.id,
  name: shops.name,
  slug: shops.slug,
  city: shops.city,
  area: shops.area,
  status: shops.status,
  ownerId: shops.ownerId,
  ownerName: users.name,
  ownerEmail: users.email,
  ownerActive: users.isActive,
  submittedAt: shops.submittedAt,
  approvedAt: shops.approvedAt,
  avgRating: shops.avgRating,
  reviewCount: shops.reviewCount,
  createdAt: shops.createdAt,
};

type ListRow = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  area: string | null;
  status: ShopStatus;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerActive: boolean;
  submittedAt: Date | null;
  approvedAt: Date | null;
  avgRating: number;
  reviewCount: number;
  createdAt: Date;
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toListItem(r: ListRow): AdminShopListItem {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    city: r.city,
    area: r.area,
    status: r.status,
    ownerId: r.ownerId,
    ownerName: r.ownerName,
    ownerEmail: r.ownerEmail,
    ownerActive: r.ownerActive,
    reviewCount: r.reviewCount,
    avgRating: Number(r.avgRating),
    submittedAt: iso(r.submittedAt),
    approvedAt: iso(r.approvedAt),
    createdAt: r.createdAt.toISOString(),
  };
}

/** Pending lists only submitted shops: a draft is still in the onboarding wizard (Phase 3). */
const statusWhere = (status: ShopStatus): SQL | undefined =>
  status === 'pending'
    ? and(eq(shops.status, 'pending'), isNotNull(shops.submittedAt))
    : eq(shops.status, status);

export async function listShops(
  db: DbOrTx,
  q: AdminShopListQuery,
): Promise<{ rows: AdminShopListItem[]; total: number }> {
  const pattern = q.q ? containsPattern(q.q) : undefined;
  const where = and(
    statusWhere(q.status),
    pattern
      ? or(
          ilike(shops.name, pattern),
          ilike(shops.city, pattern),
          ilike(shops.area, pattern),
          ilike(users.email, pattern),
        )
      : undefined,
  );
  // The pending tab is a queue: oldest submission first. The others show recent changes first.
  const order =
    q.status === 'pending'
      ? [asc(shops.submittedAt), asc(shops.id)]
      : [desc(shops.updatedAt), asc(shops.id)];
  const [rows, [count]] = await Promise.all([
    db
      .select(listColumns)
      .from(shops)
      .innerJoin(users, eq(users.id, shops.ownerId))
      .where(where)
      .orderBy(...order)
      .limit(q.limit)
      .offset((q.page - 1) * q.limit),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(shops)
      .innerJoin(users, eq(users.id, shops.ownerId))
      .where(where),
  ]);
  return { rows: rows.map(toListItem), total: Number(count?.n ?? 0) };
}

export async function countShopsByStatus(db: DbOrTx): Promise<AdminShopCounts> {
  const [row] = await db
    .select({
      pending: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'pending' AND ${shops.submittedAt} IS NOT NULL)::int`,
      approved: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'approved')::int`,
      rejected: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'rejected')::int`,
      suspended: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'suspended')::int`,
    })
    .from(shops);
  return {
    pending: Number(row?.pending ?? 0),
    approved: Number(row?.approved ?? 0),
    rejected: Number(row?.rejected ?? 0),
    suspended: Number(row?.suspended ?? 0),
  };
}

/** Everything the review page shows except the history, or undefined for an unknown id. Drafts included. */
export async function findShopDetail(
  db: DbOrTx,
  id: string,
): Promise<Omit<AdminShopDetail, 'history'> | undefined> {
  const [base] = await db
    .select({
      ...listColumns,
      description: shops.description,
      phone: shops.phone,
      address: shops.address,
      lat: shops.lat,
      lng: shops.lng,
      logoUrl: shops.logoUrl,
      coverUrl: shops.coverUrl,
      rejectReason: shops.rejectReason,
      timezone: shops.timezone,
      autoConfirm: shops.autoConfirm,
      minNoticeMin: shops.minNoticeMin,
      maxDaysAhead: shops.maxDaysAhead,
      ownerPhone: users.phone,
      ownerVerified: users.emailVerified,
      ownerCreatedAt: users.createdAt,
    })
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(eq(shops.id, id))
    .limit(1);
  if (!base) return undefined;

  const [hours, serviceRows, staffRows, photos, [stats]] = await Promise.all([
    listHours(db, id),
    db
      .select({
        id: services.id,
        name: services.name,
        categoryName: categories.name,
        durationMin: services.durationMin,
        price: services.price,
        isActive: services.isActive,
      })
      .from(services)
      .leftJoin(categories, eq(categories.id, services.categoryId))
      .where(eq(services.shopId, id))
      .orderBy(asc(services.sortOrder), asc(services.name)),
    db
      .select({
        id: staff.id,
        name: staff.name,
        isActive: staff.isActive,
        serviceCount: sql<number>`count(${staffServices.serviceId})::int`,
      })
      .from(staff)
      .leftJoin(staffServices, eq(staffServices.staffId, staff.id))
      .where(eq(staff.shopId, id))
      .groupBy(staff.id)
      .orderBy(asc(staff.name)),
    db
      .select({
        id: shopPhotos.id,
        url: shopPhotos.url,
        isHidden: shopPhotos.isHidden,
        sortOrder: shopPhotos.sortOrder,
      })
      .from(shopPhotos)
      .where(eq(shopPhotos.shopId, id))
      .orderBy(asc(shopPhotos.sortOrder), asc(shopPhotos.createdAt)),
    db
      .select({
        upcomingActive: sql<number>`count(*) FILTER (WHERE ${bookings.status} IN ('pending', 'confirmed') AND ${bookings.startsAt} > now())::int`,
        completed: sql<number>`count(*) FILTER (WHERE ${bookings.status} = 'completed')::int`,
        cancelled: sql<number>`count(*) FILTER (WHERE ${bookings.status} = 'cancelled')::int`,
      })
      .from(bookings)
      .where(eq(bookings.shopId, id)),
  ]);

  const { ownerPhone, ownerVerified, ownerCreatedAt, ...rest } = base;
  return {
    ...toListItem(rest),
    description: rest.description,
    phone: rest.phone,
    address: rest.address,
    lat: rest.lat === null ? null : Number(rest.lat),
    lng: rest.lng === null ? null : Number(rest.lng),
    logoUrl: rest.logoUrl,
    coverUrl: rest.coverUrl,
    rejectReason: rest.rejectReason,
    timezone: rest.timezone,
    autoConfirm: rest.autoConfirm,
    minNoticeMin: rest.minNoticeMin,
    maxDaysAhead: rest.maxDaysAhead,
    owner: {
      id: rest.ownerId,
      name: rest.ownerName,
      email: rest.ownerEmail,
      phone: ownerPhone,
      isActive: rest.ownerActive,
      emailVerified: ownerVerified,
      createdAt: ownerCreatedAt.toISOString(),
    },
    hours,
    services: serviceRows.map((s) => ({ ...s, price: Number(s.price) })),
    staff: staffRows.map((s) => ({ ...s, serviceCount: Number(s.serviceCount) })),
    photos,
    bookingStats: {
      upcomingActive: Number(stats?.upcomingActive ?? 0),
      completed: Number(stats?.completed ?? 0),
      cancelled: Number(stats?.cancelled ?? 0),
    },
  };
}

export async function findShopState(db: DbOrTx, id: string) {
  const [row] = await db
    .select({ status: shops.status, submittedAt: shops.submittedAt, name: shops.name })
    .from(shops)
    .where(eq(shops.id, id))
    .limit(1);
  return row;
}

/**
 * One guarded status change: only from the expected status (and, for approve/reject, only a submitted shop).
 * Returns the shop name, or undefined when zero rows changed (a parallel admin got there first).
 */
export async function transitionShop(
  tx: DbTx,
  id: string,
  change: {
    from: ShopStatus;
    to: ShopStatus;
    needsSubmitted: boolean;
    set?: Partial<Pick<typeof shops.$inferInsert, 'approvedAt' | 'rejectReason'>>;
  },
): Promise<{ name: string } | undefined> {
  const [row] = await tx
    .update(shops)
    .set({ status: change.to, ...change.set, updatedAt: sql`now()` })
    .where(
      and(
        eq(shops.id, id),
        eq(shops.status, change.from),
        change.needsSubmitted ? isNotNull(shops.submittedAt) : undefined,
      ),
    )
    .returning({ name: shops.name });
  return row;
}
