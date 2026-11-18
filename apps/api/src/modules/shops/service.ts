import type { CreateShopBody, MyShop, ShopRequiredItem, UpdateShopBody } from '@barber/shared';
import type { Db, DbOrTx } from '../../db/client';
import { AppError } from '../../lib/errors';
import { isUniqueViolation } from '../../lib/pgErrors';
import { getOwnShop, noShop } from './ownership';
import * as repo from './repository';
import { nextFreeSlug, slugify } from './slug';

const SLUG_RETRIES = 3;

const shopExists = () => new AppError(409, 'SHOP_EXISTS', 'You already have a shop');

/** The owner's `MyShop` view. Exported so the other Phase 3 modules can return it. */
export async function loadMyShop(db: DbOrTx, ownerId: string): Promise<MyShop> {
  const row = await repo.findShopRowByOwner(db, ownerId);
  if (!row) throw noShop();
  const [hours, photos, counts] = await Promise.all([
    repo.listHours(db, row.id),
    repo.listPhotos(db, row.id),
    repo.countActive(db, row.id),
  ]);
  return repo.toMyShop(row, hours, photos, counts);
}

export function createShopService({ db }: { db: Db }) {
  /** Shop + owner staff row + 7 default hours rows, in one transaction (spec 3.2 rule 2). */
  async function create(userId: string, body: CreateShopBody): Promise<MyShop> {
    if (await repo.shopIdByOwner(db, userId)) throw shopExists();
    const name = await repo.ownerName(db, userId);
    const base = slugify(body.name);

    for (let attempt = 0; ; attempt += 1) {
      try {
        await db.transaction(async (tx) => {
          const slug = nextFreeSlug(base, await repo.slugsLike(tx, base));
          const shopId = await repo.insertShop(tx, {
            ownerId: userId,
            name: body.name,
            slug,
            description: body.description,
            phone: body.phone,
          });
          await repo.insertOwnerStaff(tx, { shopId, userId, name });
          await repo.insertDefaultHours(tx, shopId);
        });
        break;
      } catch (error) {
        if (isUniqueViolation(error, 'shops_owner_id_unique')) throw shopExists();
        if (isUniqueViolation(error, 'shops_slug_unique') && attempt < SLUG_RETRIES) continue;
        throw error;
      }
    }
    return loadMyShop(db, userId);
  }

  async function getMine(userId: string): Promise<MyShop> {
    return loadMyShop(db, userId);
  }

  async function update(userId: string, body: UpdateShopBody): Promise<MyShop> {
    const shop = await getOwnShop(db, userId);
    await repo.updateShop(db, shop.id, body);
    return loadMyShop(db, userId);
  }

  /** Sends the shop to the admin queue (spec 3.2 rules 5–6). */
  async function submit(userId: string): Promise<MyShop> {
    const shop = await getOwnShop(db, userId);
    await db.transaction(async (tx) => {
      const row = await repo.lockShopForSubmit(tx, shop.id);
      const isDraft = row.status === 'pending' && row.submittedAt === null;
      if (!isDraft && row.status !== 'rejected') {
        throw new AppError(
          409,
          'INVALID_SHOP_STATUS',
          row.status === 'pending'
            ? 'Your shop is already waiting for approval'
            : `A shop that is ${row.status} cannot be submitted`,
        );
      }
      const missing: ShopRequiredItem[] = [];
      if (!row.phone) missing.push('phone');
      if (!row.address) missing.push('address');
      if (!row.city) missing.push('city');
      if (row.lat === null || row.lng === null) missing.push('location');
      if (!(await repo.hasOpenDay(tx, shop.id))) missing.push('hours');
      if (!(await repo.hasBookableService(tx, shop.id))) missing.push('services');
      if (missing.length > 0) {
        throw new AppError(409, 'SHOP_INCOMPLETE', 'Some shop details are missing', { missing });
      }
      await repo.markSubmitted(tx, shop.id);
    });
    return loadMyShop(db, userId);
  }

  return { create, getMine, update, submit };
}

export type ShopService = ReturnType<typeof createShopService>;
