import { and, asc, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import {
  categories,
  chatMessages,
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

/** `false` when the row is gone (deleted while it was being embedded): the caller must roll back. */
export async function markKbIndexed(tx: DbOrTx, id: string, chunkCount: number): Promise<boolean> {
  const rows = await tx
    .update(kbDocuments)
    .set({ status: 'indexed', chunkCount, error: null, updatedAt: sql`now()` })
    .where(eq(kbDocuments.id, id))
    .returning({ id: kbDocuments.id });
  return rows.length > 0;
}

/**
 * A document that already has chunks (a failed re-index) goes back to `indexed` and keeps serving its old chunks,
 * with the error shown to the admin; a new document that never indexed becomes `failed`.
 */
export async function markKbFailed(db: DbOrTx, id: string, error: string): Promise<void> {
  await db
    .update(kbDocuments)
    .set({
      status: sql`CASE WHEN ${kbDocuments.chunkCount} > 0 THEN 'indexed' ELSE 'failed' END::kb_document_status`,
      error,
      updatedAt: sql`now()`,
    })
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

/* ---------- Chat messages (task 10.5) ---------- */

/** Last `turns` messages of a session, oldest first. Only the caller's own rows (a guessed session id gives none). */
export async function loadHistory(
  db: DbOrTx,
  sessionId: string,
  userId: string | null,
  turns: number,
): Promise<{ role: 'user' | 'assistant'; content: string }[]> {
  const rows = await db
    .select({ role: chatMessages.role, content: chatMessages.content })
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.sessionId, sessionId),
        sql`${chatMessages.userId} IS NOT DISTINCT FROM ${userId}`,
      ),
    )
    .orderBy(desc(chatMessages.createdAt))
    .limit(turns);
  return rows.reverse();
}

export async function insertUserMessage(
  db: DbOrTx,
  values: { sessionId: string; userId: string | null; content: string },
): Promise<string> {
  const [row] = await db
    .insert(chatMessages)
    .values({ ...values, role: 'user' })
    .returning({ id: chatMessages.id });
  return row!.id;
}

export async function insertAssistantMessage(
  db: DbOrTx,
  values: {
    sessionId: string;
    userId: string | null;
    questionId: string;
    content: string;
    sourceIds: string[];
    topScore: number | null;
    latencyMs: number;
    model: string | null;
    isUnanswered: boolean;
  },
): Promise<string> {
  const [row] = await db
    .insert(chatMessages)
    .values({ ...values, role: 'assistant' })
    .returning({ id: chatMessages.id });
  return row!.id;
}

/** The message if it belongs to this session and caller; `role` tells whether it can be rated. */
export async function findOwnMessage(
  db: DbOrTx,
  id: string,
  sessionId: string,
  userId: string | null,
): Promise<{ role: 'user' | 'assistant' } | undefined> {
  const [row] = await db
    .select({ role: chatMessages.role })
    .from(chatMessages)
    .where(
      and(
        eq(chatMessages.id, id),
        eq(chatMessages.sessionId, sessionId),
        sql`${chatMessages.userId} IS NOT DISTINCT FROM ${userId}`,
      ),
    );
  return row;
}

export async function setMessageRating(
  db: DbOrTx,
  id: string,
  rating: 1 | -1 | null,
): Promise<void> {
  await db.update(chatMessages).set({ rating }).where(eq(chatMessages.id, id));
}

/** Indexed documents shown on /help (task 10.7), by title. */
export async function listHelpDocuments(db: DbOrTx) {
  return db
    .select({
      id: kbDocuments.id,
      title: kbDocuments.title,
      content: kbDocuments.content,
      updatedAt: kbDocuments.updatedAt,
    })
    .from(kbDocuments)
    .where(
      and(
        // Still shown while it re-indexes (its chunks stay live until the new ones replace them).
        inArray(kbDocuments.status, ['indexed', 'processing']),
        gt(kbDocuments.chunkCount, 0),
        eq(kbDocuments.showInHelp, true),
      ),
    )
    .orderBy(asc(kbDocuments.title));
}
