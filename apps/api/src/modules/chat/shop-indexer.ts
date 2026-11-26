import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import type { LlmClients } from '../../lib/llm';
import type { IngestService } from './ingest-service';
import type { JobQueue } from './queue';
import {
  listDueShopIds,
  listIndexableShopIds,
  loadShopForIndex,
  setShopIndexedAt,
  sweepNonPublicShopChunks,
} from './repository';
import { buildShopDocument } from './shop-document';

/**
 * Keeps each public shop's chunks in sync (task 10.3). `schedule` and `remove` return at once and run on the
 * background queue, so a slow embedding never slows a barber's save or an admin action. The reindex job catches
 * anything missed (`updated_at > indexed_at`) and sweeps chunks of shops that are not public any more.
 */

export const REINDEX_BATCH = 100;

export type ReindexResult = { indexed: number; removed: number; failed: number };

export type ShopIndexer = {
  /** Index the shop now if it is public, else remove its chunks. Queued. */
  schedule(shopId: string): void;
  /** Remove the shop's chunks. Queued. */
  remove(shopId: string): void;
  /** The cron job: index due shops (max 100) and sweep non-public ones. Awaited. `onlyShopIds` scopes tests. */
  reindexDue(options?: { onlyShopIds?: string[] }): Promise<ReindexResult>;
  /** Queue every public shop. Returns how many were queued. */
  reindexAll(): Promise<number>;
  /** Index or remove one shop and wait (scripts and tests). */
  syncNow(shopId: string): Promise<'indexed' | 'removed' | 'missing'>;
  /** The shared background queue (the KB upload uses it too). */
  queue: JobQueue;
  drain(timeoutMs?: number): Promise<void>;
};

export function createShopIndexer({
  db,
  ingest,
  llm,
  queue,
  logger,
}: {
  db: Db;
  ingest: IngestService;
  llm: Pick<LlmClients, 'enabled'>;
  queue: JobQueue;
  logger: Pick<Logger, 'info' | 'warn'>;
}): ShopIndexer {
  async function syncNow(shopId: string): Promise<'indexed' | 'removed' | 'missing'> {
    const shop = await loadShopForIndex(db, shopId);
    if (!shop) {
      await ingest.removeSource('shop', shopId);
      return 'missing';
    }
    if (!shop.indexable) {
      await ingest.removeSource('shop', shopId);
      return 'removed';
    }
    const { text, metadata } = buildShopDocument(shop);
    await ingest.indexSource(
      { sourceType: 'shop', sourceId: shop.id, title: shop.name, text, metadata },
      // Same transaction as the chunk swap. Edits made while embedding leave updated_at > indexed_at for the job.
      (tx) => setShopIndexedAt(tx, shop.id, shop.snapshot),
    );
    return 'indexed';
  }

  return {
    queue,
    syncNow,
    schedule(shopId) {
      // Without a model nothing can be embedded; the job picks the shop up once a key is set.
      if (!llm.enabled) return;
      queue.enqueue(`shop:${shopId}`, () => syncNow(shopId));
    },
    remove(shopId) {
      queue.enqueue(`shop:${shopId}`, () => ingest.removeSource('shop', shopId));
    },
    async reindexDue(options = {}) {
      const ids = await listDueShopIds(db, REINDEX_BATCH, options.onlyShopIds);
      let indexed = 0;
      let failed = 0;
      for (const id of ids) {
        try {
          if ((await syncNow(id)) === 'indexed') indexed += 1;
        } catch (error) {
          failed += 1;
          logger.warn(
            { shopId: id, err: error instanceof Error ? error.name : typeof error },
            'shop_index_failed',
          );
        }
      }
      const removed = await sweepNonPublicShopChunks(db);
      logger.info({ indexed, removed, failed }, 'shops_reindexed');
      return { indexed, removed, failed };
    },
    async reindexAll() {
      const ids = await listIndexableShopIds(db);
      for (const id of ids) queue.enqueue(`shop:${id}`, () => syncNow(id));
      return ids.length;
    },
    drain: (timeoutMs) => queue.drain(timeoutMs),
  };
}

/** Default for apps and services built without the chatbot (most tests). */
export const noopShopIndexer: ShopIndexer = {
  schedule: () => undefined,
  remove: () => undefined,
  reindexDue: () => Promise.resolve({ indexed: 0, removed: 0, failed: 0 }),
  reindexAll: () => Promise.resolve(0),
  syncNow: () => Promise.resolve('missing'),
  queue: {
    enqueue: () => undefined,
    drain: () => Promise.resolve(),
    size: () => 0,
  },
  drain: () => Promise.resolve(),
};
