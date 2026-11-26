import { and, asc, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import {
  categories,
  documentChunks,
  kbDocuments,
  services,
  shopHours,
  shops,
  staff,
  users,
  type ChunkMetadata,
} from '../../db/schema';
import type { ShopForIndex } from './shop-document';

/** Drizzle queries for chunks and KB documents (tasks 10.2–10.5). */

export type ChunkSourceType = 'kb' | 'shop';
export type NewChunk = { content: string; embedding: number[]; metadata: ChunkMetadata };

/** Delete-then-insert of one source's chunks. Call inside a transaction. */
export async function replaceSourceChunks(
  tx: DbOrTx,
  sourceType: ChunkSourceType,
  sourceId: string,
  chunks: NewChunk[],
): Promise<void> {
  await tx
    .delete(documentChunks)
    .where(and(eq(documentChunks.sourceType, sourceType), eq(documentChunks.sourceId, sourceId)));
  if (chunks.length === 0) return;
  await tx.insert(documentChunks).values(
    chunks.map((c, chunkIndex) => ({
      sourceType,
      sourceId,
      chunkIndex,
      content: c.content,
      embedding: c.embedding,
      metadata: c.metadata,
    })),
  );
}

export async function deleteSourceChunks(
  db: DbOrTx,
  sourceType: ChunkSourceType,
  sourceId: string,
): Promise<number> {
  const rows = await db
    .delete(documentChunks)
    .where(and(eq(documentChunks.sourceType, sourceType), eq(documentChunks.sourceId, sourceId)))
    .returning({ id: documentChunks.id });
  return rows.length;
}

export async function findKbDocumentForIndex(db: DbOrTx, id: string) {
  const [row] = await db
    .select({
      id: kbDocuments.id,
      title: kbDocuments.title,
      content: kbDocuments.content,
      showInHelp: kbDocuments.showInHelp,
      uploadedBy: kbDocuments.uploadedBy,
    })
    .from(kbDocuments)
    .where(eq(kbDocuments.id, id));
  return row;
}

export async function markKbIndexed(tx: DbOrTx, id: string, chunkCount: number): Promise<void> {
  await tx
    .update(kbDocuments)
    .set({ status: 'indexed', chunkCount, error: null, updatedAt: sql`now()` })
    .where(eq(kbDocuments.id, id));
}

export async function markKbFailed(db: DbOrTx, id: string, error: string): Promise<void> {
  await db
    .update(kbDocuments)
    .set({ status: 'failed', error, updatedAt: sql`now()` })
    .where(eq(kbDocuments.id, id));
}

/* ---------- Shops (task 10.3) ---------- */

/** A shop is indexable when it is public: approved and its owner active (ARCHITECTURE §5). */
const indexableShop = sql`s.status = 'approved' AND o.is_active`;

/** `snapshot` is `updated_at` as Postgres text: a JS Date would drop the microseconds and the shop would stay due. */
export type ShopIndexRow = ShopForIndex & { indexable: boolean; snapshot: string };

/** Everything the shop document needs, plus `updated_at` as the snapshot for `indexed_at`. */
export async function loadShopForIndex(db: DbOrTx, id: string): Promise<ShopIndexRow | undefined> {
  const [shop] = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      city: shops.city,
      area: shops.area,
      address: shops.address,
      timezone: shops.timezone,
      avgRating: shops.avgRating,
      reviewCount: shops.reviewCount,
      snapshot: sql<string>`${shops.updatedAt}::text`,
      indexable: sql<boolean>`(${shops.status} = 'approved' AND ${users.isActive})`,
    })
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(eq(shops.id, id));
  if (!shop) return undefined;
  const [serviceRows, hourRows, staffRows] = await Promise.all([
    db
      .select({
        name: services.name,
        price: services.price,
        durationMin: services.durationMin,
        categoryName: categories.name,
        categorySlug: categories.slug,
      })
      .from(services)
      .leftJoin(categories, eq(categories.id, services.categoryId))
      .where(and(eq(services.shopId, id), eq(services.isActive, true)))
      .orderBy(asc(services.sortOrder), asc(services.name)),
    db
      .select({
        weekday: shopHours.weekday,
        opensAt: shopHours.opensAt,
        closesAt: shopHours.closesAt,
        isClosed: shopHours.isClosed,
      })
      .from(shopHours)
      .where(eq(shopHours.shopId, id)),
    db
      .select({ name: staff.name })
      .from(staff)
      .where(and(eq(staff.shopId, id), eq(staff.isActive, true)))
      .orderBy(asc(staff.name)),
  ]);
  return {
    ...shop,
    services: serviceRows.map((s) => ({
      name: s.name,
      price: s.price,
      durationMin: s.durationMin,
      category:
        s.categoryName && s.categorySlug ? { name: s.categoryName, slug: s.categorySlug } : null,
    })),
    hours: hourRows,
    staff: staffRows.map((s) => s.name),
  };
}

/** Raw SQL on purpose: a Drizzle update would bump `updated_at` ($onUpdate) and the shop would stay due. */
export async function setShopIndexedAt(tx: DbOrTx, id: string, snapshot: string): Promise<void> {
  await tx.execute(sql`UPDATE shops SET indexed_at = ${snapshot}::timestamptz WHERE id = ${id}`);
}

/** Public shops never indexed, or changed since (oldest change first). */
export async function listDueShopIds(
  db: DbOrTx,
  limit: number,
  onlyShopIds?: string[],
): Promise<string[]> {
  const scope = onlyShopIds
    ? sql`AND s.id IN (${sql.join(
        onlyShopIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`
    : sql``;
  if (onlyShopIds?.length === 0) return [];
  const result = await db.execute<{ id: string }>(sql`
    SELECT s.id FROM shops s JOIN users o ON o.id = s.owner_id
    WHERE ${indexableShop} AND (s.indexed_at IS NULL OR s.updated_at > s.indexed_at) ${scope}
    ORDER BY s.updated_at ASC LIMIT ${limit}`);
  return result.rows.map((r) => r.id);
}

export async function listIndexableShopIds(db: DbOrTx): Promise<string[]> {
  const result = await db.execute<{ id: string }>(sql`
    SELECT s.id FROM shops s JOIN users o ON o.id = s.owner_id WHERE ${indexableShop} ORDER BY s.name`);
  return result.rows.map((r) => r.id);
}

/** Deletes the chunks of every shop that is not public any more. Returns the number of shops cleaned. */
export async function sweepNonPublicShopChunks(db: DbOrTx): Promise<number> {
  const result = await db.execute<{ source_id: string }>(sql`
    DELETE FROM document_chunks c
    WHERE c.source_type = 'shop' AND NOT EXISTS (
      SELECT 1 FROM shops s JOIN users o ON o.id = s.owner_id WHERE s.id = c.source_id AND ${indexableShop})
    RETURNING c.source_id`);
  return new Set(result.rows.map((r) => r.source_id)).size;
}

/** Marks the barber's shop changed (so the reindex job sees it) and returns its id. */
export async function touchShopOfOwner(db: DbOrTx, ownerId: string): Promise<string | undefined> {
  const [row] = await db
    .update(shops)
    .set({ updatedAt: sql`now()` })
    .where(eq(shops.ownerId, ownerId))
    .returning({ id: shops.id });
  return row?.id;
}

export async function findShopIdOfOwner(db: DbOrTx, ownerId: string): Promise<string | undefined> {
  const [row] = await db.select({ id: shops.id }).from(shops).where(eq(shops.ownerId, ownerId));
  return row?.id;
}
