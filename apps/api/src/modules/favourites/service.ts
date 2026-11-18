import {
  FAVOURITES_MAX,
  type ListResponse,
  type Paginated,
  type PaginationQuery,
  type ShopCard,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import { cardsByIds, isPublicShop } from '../shops/public-repository';
import {
  countFavourites,
  countPublicFavourites,
  deleteFavourite,
  hasFavourite,
  insertFavourite,
  listPublicFavouriteIds,
  lockCustomer,
} from './repository';

/**
 * Customer favourites (FR-SRCH-05). The customer is always the caller (`req.user.id`); no route
 * takes a customer id, so a customer can only see and change their own list.
 */
export function createFavouriteService({ db }: { db: Db }) {
  async function list(customerId: string, page: PaginationQuery): Promise<Paginated<ShopCard>> {
    const [ids, total] = await Promise.all([
      listPublicFavouriteIds(db, customerId, page),
      countPublicFavourites(db, customerId),
    ]);
    return {
      data: await cardsByIds(db, ids),
      meta: { page: page.page, limit: page.limit, total },
    };
  }

  async function ids(customerId: string): Promise<ListResponse<string>> {
    return { data: await listPublicFavouriteIds(db, customerId) };
  }

  async function add(customerId: string, shopId: string): Promise<void> {
    if (!(await isPublicShop(db, shopId))) throw notFound('Shop not found');
    await db.transaction(async (tx) => {
      await lockCustomer(tx, customerId);
      if (await hasFavourite(tx, customerId, shopId)) return;
      if ((await countFavourites(tx, customerId)) >= FAVOURITES_MAX) {
        throw new AppError(409, 'FAVOURITE_LIMIT', `You can save up to ${FAVOURITES_MAX} shops`);
      }
      await insertFavourite(tx, customerId, shopId);
    });
  }

  /** Works for any shop, public or not, so a suspended shop can always be removed. */
  async function remove(customerId: string, shopId: string): Promise<void> {
    await deleteFavourite(db, customerId, shopId);
  }

  return { list, ids, add, remove };
}

export type FavouriteService = ReturnType<typeof createFavouriteService>;
