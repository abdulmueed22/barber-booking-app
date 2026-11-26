import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { db } from '../../db/client';
import { documentChunks, kbDocuments } from '../../db/schema';
import { LlmUnavailableError } from '../../lib/llm';
import { createFakeLlm } from '../../lib/llm-fake';
import { runDbTests } from '../../test/db';
import { createIngestService } from './ingest-service';

const silent = { warn: () => undefined, info: () => undefined };
const kbIds: string[] = [];
const shopSourceIds: string[] = [];

async function chunksOf(sourceType: 'kb' | 'shop', sourceId: string) {
  return db
    .select({
      chunkIndex: documentChunks.chunkIndex,
      content: documentChunks.content,
      metadata: documentChunks.metadata,
      embedding: documentChunks.embedding,
    })
    .from(documentChunks)
    .where(and(eq(documentChunks.sourceType, sourceType), eq(documentChunks.sourceId, sourceId)))
    .orderBy(asc(documentChunks.chunkIndex));
}

async function insertKb(content: string, title = 'Test FAQ') {
  const [row] = await db
    .insert(kbDocuments)
    .values({ title, content, mimeType: 'text/markdown' })
    .returning({ id: kbDocuments.id });
  kbIds.push(row!.id);
  return row!.id;
}

describe.skipIf(!runDbTests)('ingest service (db)', () => {
  const ingest = createIngestService({ db, llm: createFakeLlm(), logger: silent });

  afterAll(async () => {
    if (kbIds.length) {
      await db
        .delete(documentChunks)
        .where(and(eq(documentChunks.sourceType, 'kb'), inArray(documentChunks.sourceId, kbIds)));
      await db.delete(kbDocuments).where(inArray(kbDocuments.id, kbIds));
    }
    if (shopSourceIds.length) {
      await db
        .delete(documentChunks)
        .where(
          and(
            eq(documentChunks.sourceType, 'shop'),
            inArray(documentChunks.sourceId, shopSourceIds),
          ),
        );
    }
  });

  it('indexSource inserts chunks with metadata and 768-number vectors', async () => {
    const sourceId = randomUUID();
    shopSourceIds.push(sourceId);
    const { chunkCount } = await ingest.indexSource({
      sourceType: 'shop',
      sourceId,
      title: 'Fade Studio',
      text: 'Fade Studio\nArea: Gulberg, Lahore\nServices:\n- Beard trim: Rs 500, 20 min',
      metadata: { city: 'lahore', url: '/shops/fade-studio' },
    });
    expect(chunkCount).toBe(1);
    const [chunk] = await chunksOf('shop', sourceId);
    expect(chunk!.content.startsWith('Fade Studio\n\n')).toBe(true);
    expect(chunk!.embedding).toHaveLength(768);
    expect(chunk!.metadata).toEqual({
      city: 'lahore',
      url: '/shops/fade-studio',
      sourceType: 'shop',
      sourceId,
      title: 'Fade Studio',
    });
  });

  it('re-indexing replaces the old chunks (delete then insert)', async () => {
    const sourceId = randomUUID();
    shopSourceIds.push(sourceId);
    const src = { sourceType: 'shop' as const, sourceId, title: 'Shop', metadata: {} };
    await ingest.indexSource({ ...src, text: 'old words '.repeat(300) });
    expect((await chunksOf('shop', sourceId)).length).toBeGreaterThan(1);
    await ingest.indexSource({ ...src, text: 'brand new text' });
    const after = await chunksOf('shop', sourceId);
    expect(after.map((c) => c.content)).toEqual(['Shop\n\nbrand new text']);
  });

  it('a failed embed keeps the old chunks', async () => {
    const sourceId = randomUUID();
    shopSourceIds.push(sourceId);
    const src = { sourceType: 'shop' as const, sourceId, title: 'Shop', metadata: {} };
    await ingest.indexSource({ ...src, text: 'first version' });
    const failing = createIngestService({
      db,
      logger: silent,
      llm: createFakeLlm({
        overrides: {
          embedDocuments: () => Promise.reject(new LlmUnavailableError('quota', 'gemini')),
        },
      }),
    });
    await expect(failing.indexSource({ ...src, text: 'second version' })).rejects.toThrow();
    expect((await chunksOf('shop', sourceId)).map((c) => c.content)).toEqual([
      'Shop\n\nfirst version',
    ]);
  });

  it('removeSource deletes only that source', async () => {
    const a = randomUUID();
    const b = randomUUID();
    shopSourceIds.push(a, b);
    for (const id of [a, b]) {
      await ingest.indexSource({
        sourceType: 'shop',
        sourceId: id,
        title: 'S',
        text: 'x y',
        metadata: {},
      });
    }
    expect(await ingest.removeSource('shop', a)).toBe(1);
    expect(await chunksOf('shop', a)).toHaveLength(0);
    expect(await chunksOf('shop', b)).toHaveLength(1);
  });

  it('indexKbDocument sets indexed, chunk_count and the help link', async () => {
    const id = await insertKb('Q: How do I cancel?\nA: From My bookings.');
    expect(await ingest.indexKbDocument(id)).toBe('indexed');
    const [doc] = await db.select().from(kbDocuments).where(eq(kbDocuments.id, id));
    expect(doc).toMatchObject({ status: 'indexed', chunkCount: 1, error: null });
    const [chunk] = await chunksOf('kb', id);
    expect(chunk!.metadata.url).toBe(`/help#doc-${id}`);
  });

  it('indexKbDocument marks the row failed with a safe message', async () => {
    const id = await insertKb('Some FAQ text');
    const failing = createIngestService({
      db,
      logger: silent,
      llm: createFakeLlm({
        overrides: {
          embedDocuments: () =>
            Promise.reject(new LlmUnavailableError('overloaded', 'gemini-embeddings')),
        },
      }),
    });
    expect(await failing.indexKbDocument(id)).toBe('failed');
    const [doc] = await db.select().from(kbDocuments).where(eq(kbDocuments.id, id));
    expect(doc).toMatchObject({ status: 'failed', error: 'Could not reach the embedding service' });
  });

  it('a source over 400 chunks fails', async () => {
    const id = await insertKb('word '.repeat(90_000));
    expect(await ingest.indexKbDocument(id)).toBe('failed');
    const [doc] = await db.select().from(kbDocuments).where(eq(kbDocuments.id, id));
    expect(doc!.error).toBe('Document is too long; split it into smaller files');
    expect(await chunksOf('kb', id)).toHaveLength(0);
  });
});
