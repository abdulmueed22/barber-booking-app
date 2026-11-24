import type { AdminUserListItem, AdminUserListQuery, ShopStatus } from '@barber/shared';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx, DbTx } from '../../../db/client';
import { bookings, reviews, shops, users } from '../../../db/schema';
import { containsPattern } from '../search';

/** Explicit columns: never the password hash (ARCHITECTURE §5). */
const columns = {
  id: users.id,
  name: users.name,
  email: users.email,
  phone: users.phone,
  role: users.role,
  isActive: users.isActive,
  emailVerified: users.emailVerified,
  createdAt: users.createdAt,
  lastLoginAt: users.lastLoginAt,
  shopId: shops.id,
  shopName: shops.name,
  shopStatus: shops.status,
};

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: AdminUserListItem['role'];
  isActive: boolean;
  emailVerified: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  shopId: string | null;
  shopName: string | null;
  shopStatus: ShopStatus | null;
};

function toItem(r: Row): AdminUserListItem {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    role: r.role,
    isActive: r.isActive,
    emailVerified: r.emailVerified,
    createdAt: r.createdAt.toISOString(),
    lastLoginAt: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
    shop:
      r.shopId && r.shopName && r.shopStatus
        ? { id: r.shopId, name: r.shopName, status: r.shopStatus }
        : null,
  };
}

export async function listUsers(
  db: DbOrTx,
  q: AdminUserListQuery,
): Promise<{ rows: AdminUserListItem[]; total: number }> {
  const pattern = q.q ? containsPattern(q.q) : undefined;
  const where: SQL | undefined = and(
    pattern ? or(ilike(users.name, pattern), ilike(users.email, pattern)) : undefined,
    q.role ? eq(users.role, q.role) : undefined,
    q.status ? eq(users.isActive, q.status === 'active') : undefined,
  );
  const [rows, [count]] = await Promise.all([
    db
      .select(columns)
      .from(users)
      .leftJoin(shops, eq(shops.ownerId, users.id))
      .where(where)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(q.limit)
      .offset((q.page - 1) * q.limit),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(where),
  ]);
  return { rows: rows.map(toItem), total: Number(count?.n ?? 0) };
}

export async function findUser(db: DbOrTx, id: string): Promise<AdminUserListItem | undefined> {
  const [row] = await db
    .select(columns)
    .from(users)
    .leftJoin(shops, eq(shops.ownerId, users.id))
    .where(eq(users.id, id))
    .limit(1);
  return row ? toItem(row) : undefined;
}

/** Booking and review counts for the detail page. */
export async function userStats(db: DbOrTx, id: string, shopId: string | null) {
  const active = sql`${bookings.status} IN ('pending', 'confirmed') AND ${bookings.startsAt} > now()`;
  const [[own], [rev], [shop]] = await Promise.all([
    db
      .select({
        total: sql<number>`count(*)::int`,
        upcoming: sql<number>`count(*) FILTER (WHERE ${active})::int`,
      })
      .from(bookings)
      .where(eq(bookings.customerId, id)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(reviews)
      .where(eq(reviews.customerId, id)),
    shopId
      ? db
          .select({ upcoming: sql<number>`count(*) FILTER (WHERE ${active})::int` })
          .from(bookings)
          .where(eq(bookings.shopId, shopId))
      : Promise.resolve([{ upcoming: 0 }]),
  ]);
  return {
    bookingsTotal: Number(own?.total ?? 0),
    bookingsUpcoming: Number(own?.upcoming ?? 0),
    reviews: Number(rev?.n ?? 0),
    shopBookingsUpcoming: Number(shop?.upcoming ?? 0),
  };
}

/** Guarded status change: only from the opposite state. Returns the email, or undefined when nothing changed. */
export async function setUserActive(
  tx: DbTx,
  id: string,
  isActive: boolean,
): Promise<{ email: string; role: AdminUserListItem['role'] } | undefined> {
  const [row] = await tx
    .update(users)
    .set({ isActive, updatedAt: sql`now()` })
    .where(and(eq(users.id, id), eq(users.isActive, !isActive)))
    .returning({ email: users.email, role: users.role });
  return row;
}
