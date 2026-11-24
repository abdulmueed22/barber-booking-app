import { logger } from '../../lib/logger';

/**
 * Shop status side effects (task 8.2). Admin approve/reject (task 9.2) calls these after its transaction commits;
 * the real implementation is the notifier's `shopEvents`, passed through `AppDeps.shopEvents`.
 */
export type ShopEvents = {
  approved(shop: { id: string }): Promise<void>;
  rejected(shop: { id: string; reason: string }): Promise<void>;
};

export const noopShopEvents: ShopEvents = {
  approved: () => Promise.resolve(),
  rejected: () => Promise.resolve(),
};

/** Runs an event and swallows its error: a failed notification never fails the request. */
export async function emitShopSafely<K extends keyof ShopEvents>(
  events: ShopEvents,
  name: K,
  shop: Parameters<ShopEvents[K]>[0],
): Promise<void> {
  try {
    // The two handlers take compatible payloads; the generic keeps call sites typed.
    await (events[name] as (s: typeof shop) => Promise<void>)(shop);
  } catch (error) {
    logger.error(
      { shopId: shop.id, event: name, err: error instanceof Error ? error.name : typeof error },
      'shop_event_failed',
    );
  }
}
