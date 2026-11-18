import type { ShopPhoto } from '@barber/shared';
import { and, count, eq, inArray, max } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { shopPhotos, shops } from '../../db/schema';

export type BrandImage = 'logo' | 'cover';

export async function brandPublicId(
  db: DbOrTx,
  shopId: string,
  kind: BrandImage,
): Promise<string | null> {
  const [row] = await db
    .select({ logo: shops.logoPublicId, cover: shops.coverPublicId })
    .from(shops)
    .where(eq(shops.id, shopId));
  return row ? row[kind] : null;
}

export async function setBrandImage(
  db: DbOrTx,
  shopId: string,
  kind: BrandImage,
  image: { url: string | null; publicId: string | null },
): Promise<void> {
  const values =
    kind === 'logo'
      ? { logoUrl: image.url, logoPublicId: image.publicId }
      : { coverUrl: image.url, coverPublicId: image.publicId };
  await db.update(shops).set(values).where(eq(shops.id, shopId));
}

/** All gallery photos of the shop, admin-hidden ones included (they count toward the limit). */
export async function countPhotos(db: DbOrTx, shopId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(shopPhotos)
    .where(eq(shopPhotos.shopId, shopId));
  return row?.n ?? 0;
}

export async function hasPhotoWithPublicId(
  db: DbOrTx,
  shopId: string,
  publicId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: shopPhotos.id })
    .from(shopPhotos)
    .where(and(eq(shopPhotos.shopId, shopId), eq(shopPhotos.publicId, publicId)))
    .limit(1);
  return row !== undefined;
}

export async function insertPhoto(
  db: DbOrTx,
  row: { shopId: string; url: string; publicId: string },
): Promise<ShopPhoto> {
  const [top] = await db
    .select({ top: max(shopPhotos.sortOrder) })
    .from(shopPhotos)
    .where(eq(shopPhotos.shopId, row.shopId));
  const sortOrder = top?.top === null || top?.top === undefined ? 0 : top.top + 1;
  const [created] = await db
    .insert(shopPhotos)
    .values({ ...row, sortOrder })
    .returning({
      id: shopPhotos.id,
      url: shopPhotos.url,
      sortOrder: shopPhotos.sortOrder,
      isHidden: shopPhotos.isHidden,
    });
  if (!created) throw new Error('insertPhoto returned no row');
  return created;
}

export async function photoRows(db: DbOrTx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: shopPhotos.id, shopId: shopPhotos.shopId, publicId: shopPhotos.publicId })
    .from(shopPhotos)
    .where(inArray(shopPhotos.id, [...ids]));
}

export async function shopPhotoIds(db: DbOrTx, shopId: string): Promise<string[]> {
  const rows = await db
    .select({ id: shopPhotos.id })
    .from(shopPhotos)
    .where(eq(shopPhotos.shopId, shopId));
  return rows.map((r) => r.id);
}

export async function deletePhoto(db: DbOrTx, id: string): Promise<void> {
  await db.delete(shopPhotos).where(eq(shopPhotos.id, id));
}

export async function setPhotoOrder(db: DbOrTx, ids: readonly string[]): Promise<void> {
  for (const [index, id] of ids.entries()) {
    await db.update(shopPhotos).set({ sortOrder: index }).where(eq(shopPhotos.id, id));
  }
}
