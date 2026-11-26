import type { AdminKbDocument, AdminKbListQuery } from '@barber/shared';
import { and, count, desc, eq, ilike, ne, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../../../db/client';
import { documentChunks, kbDocuments, users } from '../../../db/schema';
import { containsPattern } from '../search';

/** Admin knowledge-base queries (task 10.4). */

/** A `processing` row older than this is treated as stuck and may be re-indexed. */
const STUCK_AFTER = sql`interval '10 minutes'`;

const kbColumns = {
  id: kbDocuments.id,
  title: kbDocuments.title,
  mimeType: kbDocuments.mimeType,
  status: kbDocuments.status,
  error: kbDocuments.error,
  chunkCount: kbDocuments.chunkCount,
  showInHelp: kbDocuments.showInHelp,
  uploaderId: users.id,
  uploaderName: users.name,
  createdAt: kbDocuments.createdAt,
  updatedAt: kbDocuments.updatedAt,
};

type KbRow = {
  id: string;
  title: string;
  mimeType: string | null;
  status: AdminKbDocument['status'];
  error: string | null;
  chunkCount: number;
  showInHelp: boolean;
  uploaderId: string | null;
  uploaderName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const toDoc = (r: KbRow): AdminKbDocument => ({
  id: r.id,
  title: r.title,
  mimeType: r.mimeType,
  status: r.status,
  error: r.error,
  chunkCount: r.chunkCount,
  showInHelp: r.showInHelp,
  uploadedBy: r.uploaderId && r.uploaderName ? { id: r.uploaderId, name: r.uploaderName } : null,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

export async function listKb(
  db: DbOrTx,
  q: AdminKbListQuery,
): Promise<{ rows: AdminKbDocument[]; total: number }> {
  const filters: SQL[] = [];
  if (q.status) filters.push(eq(kbDocuments.status, q.status));
  if (q.q) filters.push(ilike(kbDocuments.title, containsPattern(q.q)));
  const where = filters.length ? and(...filters) : undefined;
  const [rows, [totalRow]] = await Promise.all([
    db
      .select(kbColumns)
      .from(kbDocuments)
      .leftJoin(users, eq(users.id, kbDocuments.uploadedBy))
      .where(where)
      .orderBy(desc(kbDocuments.createdAt))
      .limit(q.limit)
      .offset((q.page - 1) * q.limit),
    db.select({ total: count() }).from(kbDocuments).where(where),
  ]);
  return { rows: rows.map(toDoc), total: totalRow?.total ?? 0 };
}

export async function findKb(
  db: DbOrTx,
  id: string,
): Promise<(AdminKbDocument & { content: string | null }) | undefined> {
  const [row] = await db
    .select({ ...kbColumns, content: kbDocuments.content })
    .from(kbDocuments)
    .leftJoin(users, eq(users.id, kbDocuments.uploadedBy))
    .where(eq(kbDocuments.id, id));
  return row ? { ...toDoc(row), content: row.content } : undefined;
}

/** Serialises uploads: two parallel uploads cannot both pass the "nothing is processing" check. */
export async function lockKbUploads(tx: DbOrTx): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('kb_documents_upload'))`);
}

/** A document still being indexed (and not stuck), which blocks another upload or re-index. */
export async function hasActiveProcessing(tx: DbOrTx): Promise<boolean> {
  const [row] = await tx
    .select({ id: kbDocuments.id })
    .from(kbDocuments)
    .where(
      and(
        eq(kbDocuments.status, 'processing'),
        sql`${kbDocuments.updatedAt} > now() - ${STUCK_AFTER}`,
      ),
    )
    .limit(1);
  return row !== undefined;
}

export async function insertKb(
  tx: DbOrTx,
  values: {
    title: string;
    content: string;
    mimeType: string;
    showInHelp: boolean;
    uploadedBy: string;
  },
): Promise<string> {
  const [row] = await tx
    .insert(kbDocuments)
    .values({ ...values, status: 'processing' })
    .returning({ id: kbDocuments.id });
  return row!.id;
}

/** Guarded: only a document that is not already being indexed (or is stuck). */
export async function markKbForReindex(
  tx: DbOrTx,
  id: string,
): Promise<{ title: string } | undefined> {
  const [row] = await tx
    .update(kbDocuments)
    .set({ status: 'processing', error: null })
    .where(
      and(
        eq(kbDocuments.id, id),
        sql`(${kbDocuments.status} <> 'processing' OR ${kbDocuments.updatedAt} < now() - ${STUCK_AFTER})`,
      ),
    )
    .returning({ title: kbDocuments.title });
  return row;
}

export async function updateKb(
  tx: DbOrTx,
  id: string,
  set: { title?: string; showInHelp?: boolean },
): Promise<{ title: string; showInHelp: boolean } | undefined> {
  const [row] = await tx
    .update(kbDocuments)
    .set(set)
    .where(eq(kbDocuments.id, id))
    .returning({ title: kbDocuments.title, showInHelp: kbDocuments.showInHelp });
  return row;
}

/** Keeps the chunk metadata (source chip title and /help link) in step with the document. */
export async function updateKbChunkMetadata(
  tx: DbOrTx,
  id: string,
  meta: { title: string; url: string | null },
): Promise<void> {
  const url =
    meta.url === null ? sql`'{}'::jsonb` : sql`jsonb_build_object('url', ${meta.url}::text)`;
  await tx.execute(sql`
    UPDATE document_chunks
    SET metadata = (metadata - 'url') || jsonb_build_object('title', ${meta.title}::text) || ${url}
    WHERE source_type = 'kb' AND source_id = ${id}`);
}

export async function deleteKb(tx: DbOrTx, id: string): Promise<{ title: string } | undefined> {
  await tx
    .delete(documentChunks)
    .where(and(eq(documentChunks.sourceType, 'kb'), eq(documentChunks.sourceId, id)));
  const [row] = await tx
    .delete(kbDocuments)
    .where(eq(kbDocuments.id, id))
    .returning({ title: kbDocuments.title });
  return row;
}

/**
 * The knowledge base holds one active document (spec 10 §4, 10.4): once `keepId` is indexed, every other document and
 * its chunks are deleted. Returns the titles removed.
 */
export async function deleteOtherKbDocuments(tx: DbOrTx, keepId: string): Promise<string[]> {
  await tx
    .delete(documentChunks)
    .where(and(eq(documentChunks.sourceType, 'kb'), ne(documentChunks.sourceId, keepId)));
  const rows = await tx
    .delete(kbDocuments)
    .where(ne(kbDocuments.id, keepId))
    .returning({ title: kbDocuments.title });
  return rows.map((r) => r.title);
}

export async function kbStatusCounts(
  db: DbOrTx,
): Promise<{ indexed: number; processing: number; failed: number }> {
  const rows = await db
    .select({ status: kbDocuments.status, n: count() })
    .from(kbDocuments)
    .groupBy(kbDocuments.status);
  const out = { indexed: 0, processing: 0, failed: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export async function countIndexedShops(db: DbOrTx): Promise<number> {
  const result = await db.execute<{ n: number }>(
    sql`SELECT count(DISTINCT source_id)::int AS n FROM document_chunks WHERE source_type = 'shop'`,
  );
  return result.rows[0]?.n ?? 0;
}
