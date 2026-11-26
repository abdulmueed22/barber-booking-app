import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import { composeLlm, type LlmClients } from '../../lib/llm';
import { createIngestService, type IngestService } from './ingest-service';
import { createJobQueue } from './queue';
import { createShopIndexer, noopShopIndexer, type ShopIndexer } from './shop-indexer';

/** Everything the chatbot needs at runtime: models, ingestion and the shop indexer with its queue (Phase 10). */
export type ChatRuntime = { llm: LlmClients; ingest: IngestService; indexer: ShopIndexer };

export function createChatRuntime({
  db,
  llm,
  logger,
}: {
  db: Db;
  llm: LlmClients;
  logger: Logger;
}): ChatRuntime {
  const ingest = createIngestService({ db, llm, logger });
  const queue = createJobQueue({ logger });
  return { llm, ingest, indexer: createShopIndexer({ db, ingest, llm, queue, logger }) };
}

/**
 * `createApp` default when no runtime is passed (most tests): the chatbot is disabled (503 CHAT_DISABLED) and shop
 * edits never start background indexing. `server.ts` passes the real runtime.
 */
export function disabledChatRuntime(db: Db, logger: Logger): ChatRuntime {
  const llm = composeLlm({ enabled: false, chat: [], embed: null });
  return { llm, ingest: createIngestService({ db, llm, logger }), indexer: noopShopIndexer };
}
