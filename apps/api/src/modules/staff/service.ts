import type { CreateStaffBody, StaffMember, UpdateStaffBody } from '@barber/shared';
import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import type { ImageStore } from '../../lib/cloudinary';
import { AppError } from '../../lib/errors';
import { assertOwned, getOwnShop, lockShop } from '../shops/ownership';
import { destroyQuietly, shopFolder, verifyImage } from '../uploads/service';
import * as repo from './repository';

const lastStaff = () =>
  new AppError(409, 'LAST_STAFF', 'Your shop needs at least one active barber');

type Deps = { db: Db; imageStore: ImageStore; logger: Logger };

export function createStaffService({ db, imageStore, logger }: Deps) {
  async function one(shopId: string, id: string): Promise<StaffMember> {
    const [member] = await repo.listStaffMembers(db, shopId, [id]);
    if (!member) throw new Error('Staff member vanished after write');
    return member;
  }

  async function ownedRow(shopId: string, id: string): Promise<repo.StaffRow> {
    const rows = await repo.staffRowsById(db, [id]);
    assertOwned(rows, [id], shopId, 'Staff member');
    return rows[0]!;
  }

  async function checkServices(shopId: string, serviceIds: readonly string[] | undefined) {
    if (serviceIds && serviceIds.length > 0) {
      assertOwned(await repo.serviceRows(db, serviceIds), serviceIds, shopId, 'Service');
    }
  }

  async function list(userId: string): Promise<StaffMember[]> {
    const shop = await getOwnShop(db, userId);
    return repo.listStaffMembers(db, shop.id);
  }

  async function create(userId: string, body: CreateStaffBody): Promise<StaffMember> {
    const shop = await getOwnShop(db, userId);
    await checkServices(shop.id, body.serviceIds);
    const photoPublicId = body.photoPublicId ?? null;
    const photoUrl = photoPublicId
      ? await verifyImage(imageStore, photoPublicId, shopFolder(shop.id, 'staff'))
      : null;
    const id = await db.transaction(async (tx) => {
      const staffId = await repo.insertStaff(tx, {
        shopId: shop.id,
        name: body.name,
        photoUrl,
        photoPublicId,
      });
      await repo.replaceServices(tx, staffId, body.serviceIds);
      return staffId;
    });
    return one(shop.id, id);
  }

  async function update(userId: string, id: string, body: UpdateStaffBody): Promise<StaffMember> {
    const shop = await getOwnShop(db, userId);
    const current = await ownedRow(shop.id, id);
    await checkServices(shop.id, body.serviceIds);

    let photo: { photoUrl: string | null; photoPublicId: string | null } | undefined;
    if (body.photoPublicId === null) {
      photo = { photoUrl: null, photoPublicId: null };
    } else if (body.photoPublicId !== undefined && body.photoPublicId !== current.photoPublicId) {
      photo = {
        photoUrl: await verifyImage(imageStore, body.photoPublicId, shopFolder(shop.id, 'staff')),
        photoPublicId: body.photoPublicId,
      };
    }

    await db.transaction(async (tx) => {
      if (body.isActive === false && current.isActive) {
        await lockShop(tx, shop.id);
        if ((await repo.countOtherActive(tx, shop.id, id)) === 0) throw lastStaff();
      }
      await repo.updateStaff(tx, id, { name: body.name, isActive: body.isActive, ...photo });
      if (body.serviceIds) await repo.replaceServices(tx, id, body.serviceIds);
    });

    if (photo && current.photoPublicId !== photo.photoPublicId) {
      await destroyQuietly(imageStore, logger, [current.photoPublicId]);
    }
    return one(shop.id, id);
  }

  async function remove(userId: string, id: string): Promise<void> {
    const shop = await getOwnShop(db, userId);
    const current = await ownedRow(shop.id, id);
    if (current.userId !== null) {
      throw new AppError(409, 'OWNER_STAFF', "You can't delete your own barber profile");
    }
    if (await repo.hasBookings(db, id)) {
      throw new AppError(409, 'STAFF_IN_USE', 'This barber has bookings. Deactivate them instead.');
    }
    await db.transaction(async (tx) => {
      await lockShop(tx, shop.id);
      if (current.isActive && (await repo.countOtherActive(tx, shop.id, id)) === 0) {
        throw lastStaff();
      }
      await repo.deleteStaff(tx, id);
    });
    await destroyQuietly(imageStore, logger, [current.photoPublicId]);
  }

  return { list, create, update, remove };
}

export type StaffService = ReturnType<typeof createStaffService>;
