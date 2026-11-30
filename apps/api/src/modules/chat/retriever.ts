import { sql, type SQL } from 'drizzle-orm';
import type { Db } from '../../db/client';
import type { ChunkMetadata } from '../../db/schema';
import type { ChatFilters } from '../../lib/llm';
import { containsPattern } from '../admin/search';

/**
 * Filtered vector search (task 10.5, ARCHITECTURE §11): SQL filters on the shop metadata, then pgvector cosine
 * distance (HNSW). Knowledge-base chunks are never filtered. Chunks of shops that are not public, or of KB documents
 * that are not indexed, are never returned, even if a removal was missed.
 */

export const TOP_K = 6;

export type RetrievedChunk = {
  id: string;
  sourceType: 'kb' | 'shop';
  sourceId: string;
  content: string;
  metadata: ChunkMetadata;
  /** Cosine similarity, 1 = identical. */
  score: number;
};

export function hasFilters(f: ChatFilters): boolean {
  return Boolean(f.city || f.area || f.service || f.maxPrice);
}

/** SQL for the shop filters that are present, or TRUE. */
export function shopFilterSql(f: ChatFilters): SQL {
  const parts: SQL[] = [];
  if (f.city) parts.push(sql`c.metadata->>'city' = ${f.city.trim().toLowerCase()}`);
  if (f.area)
    parts.push(sql`c.metadata->>'area' ILIKE ${containsPattern(f.area.trim().toLowerCase())}`);
  if (f.service) {
    const tag = f.service.trim().toLowerCase();
    parts.push(sql`(c.metadata->'serviceTags' ? ${tag} OR EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(c.metadata->'serviceTags') t WHERE t ILIKE ${containsPattern(tag)}))`);
  }
  if (f.maxPrice) parts.push(sql`(c.metadata->>'minPrice')::numeric <= ${f.maxPrice}`);
  return parts.length ? sql.join(parts, sql` AND `) : sql`TRUE`;
}

type Row = {
  id: string;
  source_type: 'kb' | 'shop';
  source_id: string;
  content: string;
  metadata: ChunkMetadata;
  score: number;
};

async function search(
  db: Db,
  embedding: number[],
  filters: ChatFilters,
): Promise<RetrievedChunk[]> {
  const vector = JSON.stringify(embedding);
  return db.transaction(async (tx) => {
    // Filters run after the HNSW scan; a wider candidate list keeps filtered results from coming back short.
    await tx.execute(sql`SET LOCAL hnsw.ef_search = 100`);
    const result = await tx.execute<Row>(sql`
      SELECT c.id, c.source_type, c.source_id, c.content, c.metadata,
             1 - (c.embedding <=> ${vector}::vector) AS score
      FROM document_chunks c
      LEFT JOIN shops s ON c.source_type = 'shop' AND s.id = c.source_id
      LEFT JOIN users o ON o.id = s.owner_id
      LEFT JOIN kb_documents k ON c.source_type = 'kb' AND k.id = c.source_id
      WHERE (c.source_type = 'kb' AND k.status IN ('indexed', 'processing'))
         OR (c.source_type = 'shop' AND s.status = 'approved' AND o.is_active AND ${shopFilterSql(filters)})
      ORDER BY c.embedding <=> ${vector}::vector
      LIMIT ${TOP_K}`);
    return result.rows.map((r) => ({
      id: r.id,
      sourceType: r.source_type,
      sourceId: r.source_id,
      content: r.content,
      metadata: r.metadata,
      score: Number(r.score),
    }));
  });
}

/**
 * Top 6 chunks. When filters matched no shop, searches once more without them and reports the filters as relaxed,
 * so the answer can say "no shop matched X" before naming others.
 */
export async function retrieve(
  db: Db,
  embedding: number[],
  filters: ChatFilters,
): Promise<{ chunks: RetrievedChunk[]; relaxed?: ChatFilters }> {
  const chunks = await search(db, embedding, filters);
  if (!hasFilters(filters) || chunks.some((c) => c.sourceType === 'shop')) return { chunks };
  return { chunks: await search(db, embedding, {}), relaxed: filters };
}
