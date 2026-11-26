import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import { composeLlm, type LlmClients } from '../../lib/llm';
import { createIngestService, type IngestService } from './ingest-service';
import { createJobQueue } from './queue';
import { createShopIndexer, noopShopIndexer, type ShopIndexer } from './shop-indexer';

/**
 * Default of `CHAT_MIN_SIMILARITY` (ARCHITECTURE §11). Calibrated on gemini-embedding-001 at 768 dims: on-topic
 * questions scored 0.60–0.71 and off-topic ones 0.47–0.63; the NO_ANSWER rule covers the overlap.
 */
export const DEFAULT_MIN_SIMILARITY = 0.55;

/** Everything the chatbot needs at runtime: models, ingestion, the shop indexer with its queue, the threshold. */
export type ChatRuntime = {
  llm: LlmClients;
  ingest: IngestService;
  indexer: ShopIndexer;
  /** Best similarity below this answers "I don't know". */
  minSimilarity: number;
};

export function createChatRuntime({
  db,
  llm,
  logger,
  minSimilarity = DEFAULT_MIN_SIMILARITY,
}: {
  db: Db;
  llm: LlmClients;
  logger: Logger;
  minSimilarity?: number;
}): ChatRuntime {
  const ingest = createIngestService({ db, llm, logger });
  const queue = createJobQueue({ logger });
  return {
    llm,
    ingest,
    indexer: createShopIndexer({ db, ingest, llm, queue, logger }),
    minSimilarity,
  };
}

/**
 * `createApp` default when no runtime is passed (most tests): the chatbot is disabled (503 CHAT_DISABLED) and shop
 * edits never start background indexing. `server.ts` passes the real runtime.
 */
export function disabledChatRuntime(db: Db, logger: Logger): ChatRuntime {
  const llm = composeLlm({ enabled: false, chat: [], embed: null });
  return {
    llm,
    ingest: createIngestService({ db, llm, logger }),
    indexer: noopShopIndexer,
    minSimilarity: DEFAULT_MIN_SIMILARITY,
  };
}
