import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  uuid,
  varchar,
  vector,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './columns';
import { chatRole, chunkSourceType, kbDocumentStatus } from './enums';
import { users } from './users';

/** Embedding size of the Gemini embedding model (ARCHITECTURE §11). */
export const EMBEDDING_DIMENSIONS = 768;

/** Metadata stored with every chunk and used for SQL filters before vector search. */
export type ChunkMetadata = {
  sourceType?: 'kb' | 'shop';
  sourceId?: string;
  title?: string;
  city?: string;
  area?: string;
  serviceTags?: string[];
  minPrice?: number;
  maxPrice?: number;
};

/** Chatbot knowledge base files uploaded by an admin (FR-ADM-07). */
export const kbDocuments = pgTable('kb_documents', {
  id: id(),
  title: varchar({ length: 200 }).notNull(),
  fileUrl: text(),
  content: text(),
  mimeType: varchar({ length: 100 }),
  status: kbDocumentStatus().notNull().default('processing'),
  error: text(),
  chunkCount: integer().notNull().default(0),
  uploadedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  ...timestamps,
});

/** Embedded text chunks of KB documents and approved shops. `sourceId` is polymorphic, so no FK. */
export const documentChunks = pgTable(
  'document_chunks',
  {
    id: id(),
    sourceType: chunkSourceType().notNull(),
    sourceId: uuid().notNull(),
    chunkIndex: integer().notNull(),
    content: text().notNull(),
    embedding: vector({ dimensions: EMBEDDING_DIMENSIONS }).notNull(),
    metadata: jsonb().$type<ChunkMetadata>().notNull().default({}),
    ...timestamps,
  },
  (t) => [
    index('document_chunks_source_idx').on(t.sourceType, t.sourceId),
    index('document_chunks_embedding_hnsw_idx').using('hnsw', t.embedding.op('vector_cosine_ops')),
  ],
);

/** Chat logs (FR-BOT-06/07). */
export const chatMessages = pgTable(
  'chat_messages',
  {
    id: id(),
    sessionId: uuid().notNull(),
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    role: chatRole().notNull(),
    content: text().notNull(),
    sourceIds: uuid()
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** -1 or 1, assistant rows only. */
    rating: smallint(),
    isUnanswered: boolean().notNull().default(false),
    latencyMs: integer(),
    model: varchar({ length: 100 }),
    ...timestamps,
  },
  (t) => [
    index('chat_messages_session_created_idx').on(t.sessionId, t.createdAt),
    index('chat_messages_created_idx').on(t.createdAt),
    check('chat_messages_rating_values', sql`rating IS NULL OR rating IN (-1, 1)`),
  ],
);
