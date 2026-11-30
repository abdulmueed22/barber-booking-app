import type {
  CreateServiceBody,
  ReorderBody,
  ServiceItem,
  UpdateServiceBody,
} from '@barber/shared';
import type { Db, DbOrTx } from '../../db/client';
import { AppError } from '../../lib/errors';
import { assertOwned, getOwnShop, notOwner } from '../shops/ownership';
import * as repo from './repository';

const invalidCategory = () =>
  new AppError(400, 'VALIDATION_ERROR', 'Choose a category from the list', {
    formErrors: [],
    fieldErrors: { categoryId: ['Choose a category from the list'] },
  });

async function checkCategory(db: DbOrTx, categoryId: string | null | undefined) {
  if (categoryId && !(await repo.isActiveCategory(db, categoryId))) throw invalidCategory();
}

/** Ids of another shop → 403 NOT_OWNER. Used where the whole list must belong to the shop. */
function assertNoForeign(rows: readonly { shopId: string }[], shopId: string) {
  if (rows.some((row) => row.shopId !== shopId)) throw notOwner();
}

export function createServicesService({ db }: { db: Db }) {
  async function one(shopId: string, id: string): Promise<ServiceItem> {
    const [item] = await repo.listServiceItems(db, shopId, [id]);
    if (!item) throw new Error('Service vanished after write');
    return item;
  }

  async function list(userId: string): Promise<ServiceItem[]> {
    const shop = await getOwnShop(db, userId);
    return repo.listServiceItems(db, shop.id);
  }

  async function create(userId: string, body: CreateServiceBody): Promise<ServiceItem> {
    const shop = await getOwnShop(db, userId);
    await checkCategory(db, body.categoryId);
    if (body.staffIds) {
      assertOwned(await repo.staffRows(db, body.staffIds), body.staffIds, shop.id, 'Staff member');
    }
    const id = await db.transaction(async (tx) => {
      const serviceId = await repo.insertService(tx, {
        shopId: shop.id,
        name: body.name,
        description: body.description,
        categoryId: body.categoryId ?? null,
        durationMin: body.durationMin,
        price: body.price,
        isActive: body.isActive,
        sortOrder: await repo.nextSortOrder(tx, shop.id),
      });
      const staffIds = body.staffIds ?? (await repo.activeStaffIds(tx, shop.id));
      await repo.linkStaff(
        tx,
        staffIds.map((staffId) => ({ staffId, serviceId })),
      );
      return serviceId;
    });
    return one(shop.id, id);
  }

  async function update(userId: string, id: string, body: UpdateServiceBody): Promise<ServiceItem> {
    const shop = await getOwnShop(db, userId);
    const rows = await repo.serviceRows(db, [id]);
    assertOwned(rows, [id], shop.id, 'Service');
    // A category an admin retired may stay on the service; only switching to one is refused (Phase 9 review).
    if (body.categoryId !== rows[0]?.categoryId) await checkCategory(db, body.categoryId);
    await repo.updateService(db, id, body);
    return one(shop.id, id);
  }

  async function remove(userId: string, id: string): Promise<void> {
    const shop = await getOwnShop(db, userId);
    assertOwned(await repo.serviceRows(db, [id]), [id], shop.id, 'Service');
    if (await repo.hasBookings(db, id)) {
      throw new AppError(409, 'SERVICE_IN_USE', 'This service has bookings. Hide it instead.');
    }
    await repo.deleteService(db, id);
  }

  /** `ids` must be exactly the shop's services, in the new order (spec 3.5 rule 6). */
  async function reorder(userId: string, body: ReorderBody): Promise<ServiceItem[]> {
    const shop = await getOwnShop(db, userId);
    assertNoForeign(await repo.serviceRows(db, body.ids), shop.id);
    const own = new Set(await repo.shopServiceIds(db, shop.id));
    if (own.size !== body.ids.length || body.ids.some((id) => !own.has(id))) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Send every service of the shop exactly once');
    }
    await db.transaction((tx) => repo.setSortOrder(tx, body.ids));
    return repo.listServiceItems(db, shop.id);
  }

  return { list, create, update, remove, reorder };
}

export type ServicesService = ReturnType<typeof createServicesService>;
