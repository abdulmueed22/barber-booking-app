import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { favourites, shops, users } from '../../db/schema';
import { publicShopWhere } from '../shops/public-repository';

/** Locks the customer's user row, so the 200-favourites check and insert run one at a time. */
export async function lockCustomer(db: DbOrTx, customerId: string): Promise<void> {
  await db.select({ id: users.id }).from(users).where(eq(users.id, customerId)).for('update');
}

export async function countFavourites(db: DbOrTx, customerId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(favourites)
    .where(eq(favourites.customerId, customerId));
  return Number(row?.total ?? 0);
}

export async function hasFavourite(
  db: DbOrTx,
  customerId: string,
  shopId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ shopId: favourites.shopId })
    .from(favourites)
    .where(and(eq(favourites.customerId, customerId), eq(favourites.shopId, shopId)))
    .limit(1);
  return row !== undefined;
}

export async function insertFavourite(
  db: DbOrTx,
  customerId: string,
  shopId: string,
): Promise<void> {
  await db.insert(favourites).values({ customerId, shopId }).onConflictDoNothing();
}

export async function deleteFavourite(
  db: DbOrTx,
  customerId: string,
  shopId: string,
): Promise<void> {
  await db
    .delete(favourites)
    .where(and(eq(favourites.customerId, customerId), eq(favourites.shopId, shopId)));
}

/** Ids of the customer's favourite shops that are public now, newest saved first. */
function publicFavourites(db: DbOrTx, customerId: string) {
  return db
    .select({ shopId: favourites.shopId })
    .from(favourites)
    .innerJoin(shops, eq(shops.id, favourites.shopId))
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(and(eq(favourites.customerId, customerId), publicShopWhere))
    .orderBy(desc(favourites.createdAt), favourites.shopId)
    .$dynamic();
}

export async function listPublicFavouriteIds(
  db: DbOrTx,
  customerId: string,
  page?: { page: number; limit: number },
): Promise<string[]> {
  const query = publicFavourites(db, customerId);
  const rows = page
    ? await query.limit(page.limit).offset((page.page - 1) * page.limit)
    : await query;
  return rows.map((r) => r.shopId);
}

export async function countPublicFavourites(db: DbOrTx, customerId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(favourites)
    .innerJoin(shops, eq(shops.id, favourites.shopId))
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(and(eq(favourites.customerId, customerId), publicShopWhere));
  return Number(row?.total ?? 0);
}
