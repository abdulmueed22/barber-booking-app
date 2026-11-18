import type { ShopStatus } from '@barber/shared';
import { eq } from 'drizzle-orm';
import type { DbOrTx, DbTx } from '../../db/client';
import { shops } from '../../db/schema';
import { AppError, notFound } from '../../lib/errors';

/** The caller's shop, as the other Phase 3 modules need it. */
export type OwnShop = {
  id: string;
  status: ShopStatus;
  submittedAt: Date | null;
  timezone: string;
};

const ownShopColumns = {
  id: shops.id,
  status: shops.status,
  submittedAt: shops.submittedAt,
  timezone: shops.timezone,
};

export const noShop = () => new AppError(404, 'NO_SHOP', 'You have not created a shop yet');

export const notOwner = () => new AppError(403, 'NOT_OWNER', 'This item belongs to another shop');

/**
 * The shop owned by `userId`, or 404 NO_SHOP. Routes never take a shop id from the client:
 * the shop always comes from the logged-in user.
 */
export async function getOwnShop(db: DbOrTx, userId: string): Promise<OwnShop> {
  const [row] = await db
    .select(ownShopColumns)
    .from(shops)
    .where(eq(shops.ownerId, userId))
    .limit(1);
  if (!row) throw noShop();
  return row;
}

/** `SELECT … FOR UPDATE` on the shop row, so count and overlap checks of one shop run in turn. */
export async function lockShop(tx: DbTx, shopId: string): Promise<void> {
  await tx.select({ id: shops.id }).from(shops).where(eq(shops.id, shopId)).for('update');
}

/**
 * Checks ids sent by the client against the rows found for them.
 * An id with no row → 404 NOT_FOUND; a row of another shop → 403 NOT_OWNER.
 */
export function assertOwned(
  rows: readonly { id: string; shopId: string }[],
  ids: readonly string[],
  shopId: string,
  what = 'Item',
): void {
  for (const id of ids) {
    const row = rows.find((r) => r.id === id);
    if (!row) throw notFound(`${what} not found`);
    if (row.shopId !== shopId) throw notOwner();
  }
}
