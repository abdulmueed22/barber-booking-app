import type {
  AdminUserDetail,
  AdminUserList,
  AdminUserListQuery,
  UpdateUserStatusBody,
} from '@barber/shared';
import type { Db } from '../../../db/client';
import { AppError } from '../../../lib/errors';
import { revokeAllForUser } from '../../auth/repository';
import { findShopIdOfOwner } from '../../chat/repository';
import { noopShopIndexer, type ShopIndexer } from '../../chat/shop-indexer';
import { logAdminAction } from '../audit';
import { historyOf } from '../logs/repository';
import * as repo from './repository';

const userNotFound = () => new AppError(404, 'USER_NOT_FOUND', 'User not found');

/** Admin user management (task 9.3). "Remove" is a deactivation: users own bookings and reviews we keep. */
export function createAdminUserService({
  db,
  indexer = noopShopIndexer,
}: {
  db: Db;
  indexer?: ShopIndexer;
}) {
  async function list(q: AdminUserListQuery): Promise<AdminUserList> {
    const { rows, total } = await repo.listUsers(db, q);
    return { data: rows, meta: { page: q.page, limit: q.limit, total } };
  }

  async function detail(id: string): Promise<AdminUserDetail> {
    const user = await repo.findUser(db, id);
    if (!user) throw userNotFound();
    const [stats, history] = await Promise.all([
      repo.userStats(db, id, user.shop?.id ?? null),
      historyOf(db, 'user', id),
    ]);
    return { ...user, stats, history };
  }

  /**
   * One transaction: guarded update → (deactivate) revoke every refresh token → audit row. The current access
   * token keeps working for up to 15 minutes (accepted in Phase 2); login answers 403 ACCOUNT_DISABLED at once.
   */
  async function setStatus(
    adminId: string,
    id: string,
    body: UpdateUserStatusBody,
  ): Promise<AdminUserDetail> {
    if (adminId === id) {
      throw new AppError(409, 'CANNOT_CHANGE_SELF', 'You cannot change your own account status');
    }
    await db.transaction(async (tx) => {
      const changed = await repo.setUserActive(tx, id, body.isActive);
      if (!changed) {
        const current = await repo.findUser(tx, id);
        if (!current) throw userNotFound();
        throw new AppError(
          409,
          'INVALID_USER_STATUS',
          current.isActive
            ? 'This account is already active'
            : 'This account is already deactivated',
          { current: current.isActive ? 'active' : 'inactive' },
        );
      }
      if (!body.isActive) await revokeAllForUser(tx, id);
      await logAdminAction(tx, {
        adminId,
        action: body.isActive ? 'user.reactivate' : 'user.deactivate',
        targetType: 'user',
        targetId: id,
        label: changed.email,
        details: { role: changed.role, ...(body.reason ? { reason: body.reason } : {}) },
      });
    });
    // Phase 10: a barber's shop leaves the chatbot index with its owner, and comes back on reactivation
    // (`schedule` indexes only a public shop). Queued; never fails the request.
    const shopId = await findShopIdOfOwner(db, id);
    if (shopId) {
      if (body.isActive) indexer.schedule(shopId);
      else indexer.remove(shopId);
    }
    return detail(id);
  }

  return { list, detail, setStatus };
}

export type AdminUserService = ReturnType<typeof createAdminUserService>;
