import { and, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { documentChunks, kbDocuments, type ChunkMetadata } from '../../db/schema';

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
