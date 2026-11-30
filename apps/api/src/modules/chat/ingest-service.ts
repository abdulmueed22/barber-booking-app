import type { Logger } from 'pino';
import type { Db, DbTx } from '../../db/client';
import type { ChunkMetadata } from '../../db/schema';
import { EmbeddingDimensionError, LlmUnavailableError, type LlmClients } from '../../lib/llm';
import { MAX_CHUNKS_PER_SOURCE, splitText, withTitle } from './loaders';
import {
  deleteSourceChunks,
  findKbDocumentForIndex,
  markKbFailed,
  markKbIndexed,
  replaceSourceChunks,
  type ChunkSourceType,
} from './repository';

/**
 * Load → split → embed → store (task 10.2). Embeddings are computed before the transaction, so a failed embed leaves
 * the old chunks in place; the delete-then-insert of one source then runs in one transaction.
 */

export class TooManyChunksError extends Error {
  override name = 'TooManyChunksError';
}
export class NoTextError extends Error {
  override name = 'NoTextError';
}
/** The KB row was deleted while it was being embedded; the indexing transaction rolls back. */
export class KbDocumentGoneError extends Error {
  override name = 'KbDocumentGoneError';
}

export type IndexSource = {
  sourceType: ChunkSourceType;
  sourceId: string;
  title: string;
  text: string;
  metadata: ChunkMetadata;
};

export type KbIndexedDoc = { id: string; title: string; uploadedBy: string | null };

export type IngestDeps = { db: Db; llm: LlmClients; logger: Pick<Logger, 'warn' | 'info'> };

export function kbHelpUrl(id: string, showInHelp: boolean): string | undefined {
  return showInHelp ? `/help#doc-${id}` : undefined;
}

/** A short message safe to show an admin: never a stack, a key or a provider body. */
export function safeIndexError(error: unknown, llm: Pick<LlmClients, 'enabled'>): string {
  if (error instanceof NoTextError) return 'No text found';
  if (error instanceof TooManyChunksError)
    return 'Document is too long; split it into smaller files';
  if (!llm.enabled) return 'Embedding service not configured';
  if (error instanceof LlmUnavailableError || error instanceof EmbeddingDimensionError) {
    return 'Could not reach the embedding service';
  }
  return 'Indexing failed';
}

export function createIngestService({ db, llm, logger }: IngestDeps) {
  /** Splits and embeds text, outside any transaction. */
  async function prepare(src: IndexSource) {
    const pieces = await splitText(src.text);
    if (pieces.length === 0) throw new NoTextError('No text');
    if (pieces.length > MAX_CHUNKS_PER_SOURCE) throw new TooManyChunksError('Too many chunks');
    const contents = pieces.map((p) => withTitle(src.title, p));
    const vectors = await llm.embedDocuments(contents);
    const metadata: ChunkMetadata = {
      ...src.metadata,
      sourceType: src.sourceType,
      sourceId: src.sourceId,
      title: src.title,
    };
    return contents.map((content, i) => ({ content, embedding: vectors[i]!, metadata }));
  }

  /** Replaces one source's chunks. Throws when splitting or embedding fails (old chunks stay). */
  async function indexSource(
    src: IndexSource,
    inTx?: (tx: DbTx, chunkCount: number) => Promise<void>,
  ): Promise<{ chunkCount: number }> {
    const chunks = await prepare(src);
    await db.transaction(async (tx) => {
      await replaceSourceChunks(tx, src.sourceType, src.sourceId, chunks);
      if (inTx) await inTx(tx, chunks.length);
    });
    return { chunkCount: chunks.length };
  }

  function removeSource(sourceType: ChunkSourceType, sourceId: string): Promise<number> {
    return deleteSourceChunks(db, sourceType, sourceId);
  }

  /**
   * Indexes `kb_documents.content` and sets the status. `afterIndexed` runs in the same transaction as the chunk swap
   * (task 10.4 uses it to replace the previous knowledge-base document). Never throws: a failure marks the row failed.
   */
  async function indexKbDocument(
    id: string,
    afterIndexed?: (tx: DbTx, doc: KbIndexedDoc) => Promise<void>,
  ): Promise<'indexed' | 'failed' | 'missing'> {
    const doc = await findKbDocumentForIndex(db, id);
    if (!doc) return 'missing';
    try {
      const url = kbHelpUrl(doc.id, doc.showInHelp);
      await indexSource(
        {
          sourceType: 'kb',
          sourceId: doc.id,
          title: doc.title,
          text: doc.content ?? '',
          metadata: url ? { url } : {},
        },
        async (tx, chunkCount) => {
          // Deleted meanwhile: roll back, so no orphan chunks and no replace of the live document.
          if (!(await markKbIndexed(tx, doc.id, chunkCount))) {
            throw new KbDocumentGoneError('Deleted while indexing');
          }
          if (afterIndexed) {
            await afterIndexed(tx, { id: doc.id, title: doc.title, uploadedBy: doc.uploadedBy });
          }
        },
      );
      logger.info({ kbDocumentId: doc.id }, 'kb_document_indexed');
      return 'indexed';
    } catch (error) {
      if (error instanceof KbDocumentGoneError) {
        logger.info({ kbDocumentId: doc.id }, 'kb_document_deleted_while_indexing');
        return 'missing';
      }
      logger.warn(
        { kbDocumentId: doc.id, err: error instanceof Error ? error.name : typeof error },
        'kb_document_index_failed',
      );
      await markKbFailed(db, doc.id, safeIndexError(error, llm));
      return 'failed';
    }
  }

  return { indexSource, removeSource, indexKbDocument };
}

export type IngestService = ReturnType<typeof createIngestService>;
