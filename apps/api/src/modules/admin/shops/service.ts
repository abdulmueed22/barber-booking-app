import type { AdminShopDetail, AdminShopList, AdminShopListQuery } from '@barber/shared';
import type { Db } from '../../../db/client';
import { AppError } from '../../../lib/errors';
import { noopShopIndexer, type ShopIndexer } from '../../chat/shop-indexer';
import { emitShopSafely, noopShopEvents, type ShopEvents } from '../../shops/events';
import { logAdminAction } from '../audit';
import { historyOf } from '../logs/repository';
import * as repo from './repository';
import { SHOP_RULES, shopActionBlock, type ShopAction } from './shop-status-rules';

const shopNotFound = () => new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');

/** Admin shop approval (task 9.2). */
export function createAdminShopService({
  db,
  events = noopShopEvents,
  indexer = noopShopIndexer,
}: {
  db: Db;
  events?: ShopEvents;
  indexer?: ShopIndexer;
}) {
  async function list(q: AdminShopListQuery): Promise<AdminShopList> {
    const [{ rows, total }, counts] = await Promise.all([
      repo.listShops(db, q),
      repo.countShopsByStatus(db),
    ]);
    return { data: rows, meta: { page: q.page, limit: q.limit, total, counts } };
  }

  async function detail(id: string): Promise<AdminShopDetail> {
    const [shop, history] = await Promise.all([
      repo.findShopDetail(db, id),
      historyOf(db, 'shop', id),
    ]);
    if (!shop) throw shopNotFound();
    return { ...shop, history };
  }

  /**
   * One transaction: guarded status change → audit row. Then, after commit, the shop event (emails and bell rows,
   * Phase 8). A failed notification never fails the request.
   */
  async function act(
    adminId: string,
    id: string,
    action: ShopAction,
    reason?: string,
  ): Promise<AdminShopDetail> {
    const rule = SHOP_RULES[action];
    await db.transaction(async (tx) => {
      const changed = await repo.transitionShop(tx, id, {
        from: rule.from,
        to: rule.to,
        needsSubmitted: rule.needsSubmitted,
        set:
          action === 'approve'
            ? { approvedAt: new Date(), rejectReason: null }
            : action === 'reject'
              ? { rejectReason: reason ?? null }
              : {},
      });
      if (!changed) {
        const current = await repo.findShopState(tx, id);
        if (!current) throw shopNotFound();
        const block = shopActionBlock(action, current) ?? 'INVALID_SHOP_STATUS';
        throw block === 'SHOP_NOT_SUBMITTED'
          ? new AppError(
              409,
              'SHOP_NOT_SUBMITTED',
              'This shop has not been submitted for approval yet',
            )
          : new AppError(
              409,
              'INVALID_SHOP_STATUS',
              `This shop is ${current.status}, so it cannot be changed this way`,
              { current: current.status },
            );
      }
      await logAdminAction(tx, {
        adminId,
        action: rule.log,
        targetType: 'shop',
        targetId: id,
        label: changed.name,
        details: { from: rule.from, to: rule.to, ...(reason ? { reason } : {}) },
      });
    });

    // Phase 10: the chatbot index follows the status (queued, never fails the request).
    if (action === 'approve' || action === 'reactivate') indexer.schedule(id);
    else indexer.remove(id);

    switch (action) {
      case 'approve':
        await emitShopSafely(events, 'approved', { id });
        break;
      case 'reject':
        await emitShopSafely(events, 'rejected', { id, reason: reason ?? '' });
        break;
      case 'suspend':
        await emitShopSafely(events, 'suspended', { id, reason: reason ?? '' });
        break;
      case 'reactivate':
        await emitShopSafely(events, 'reactivated', { id });
        break;
    }
    return detail(id);
  }

  return { list, detail, act };
}

export type AdminShopService = ReturnType<typeof createAdminShopService>;
