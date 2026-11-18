import { GALLERY_MAX, type MyShop, type ShopPhoto } from '@barber/shared';
import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import type { ImageStore } from '../../lib/cloudinary';
import { AppError } from '../../lib/errors';
import { assertOwned, getOwnShop, lockShop, notOwner } from '../shops/ownership';
import { listPhotos } from '../shops/repository';
import { loadMyShop } from '../shops/service';
import { destroyQuietly, shopFolder, verifyImage } from '../uploads/service';
import * as repo from './repository';

type Deps = { db: Db; imageStore: ImageStore; logger: Logger };

export function createPhotoService({ db, imageStore, logger }: Deps) {
  /** Saves a new logo or cover, then deletes the previous Cloudinary asset (spec 3.7 rule 2). */
  async function setBrand(
    userId: string,
    kind: repo.BrandImage,
    publicId: string,
  ): Promise<MyShop> {
    const shop = await getOwnShop(db, userId);
    const url = await verifyImage(imageStore, publicId, shopFolder(shop.id, kind));
    const previous = await repo.brandPublicId(db, shop.id, kind);
    await repo.setBrandImage(db, shop.id, kind, { url, publicId });
    if (previous !== publicId) await destroyQuietly(imageStore, logger, [previous]);
    return loadMyShop(db, userId);
  }

  async function removeBrand(userId: string, kind: repo.BrandImage): Promise<MyShop> {
    const shop = await getOwnShop(db, userId);
    const previous = await repo.brandPublicId(db, shop.id, kind);
    await repo.setBrandImage(db, shop.id, kind, { url: null, publicId: null });
    await destroyQuietly(imageStore, logger, [previous]);
    return loadMyShop(db, userId);
  }

  /** Adds a gallery photo. The 10-photo limit is checked under a shop lock (spec 3.7 rule 3). */
  async function addPhoto(userId: string, publicId: string): Promise<ShopPhoto> {
    const shop = await getOwnShop(db, userId);
    const url = await verifyImage(imageStore, publicId, shopFolder(shop.id, 'gallery'));
    try {
      return await db.transaction(async (tx) => {
        await lockShop(tx, shop.id);
        if (await repo.hasPhotoWithPublicId(tx, shop.id, publicId)) {
          throw new AppError(409, 'CONFLICT', 'This photo is already in your gallery');
        }
        if ((await repo.countPhotos(tx, shop.id)) >= GALLERY_MAX) {
          throw new AppError(
            409,
            'PHOTO_LIMIT',
            `A shop can have up to ${GALLERY_MAX} photos. Delete one first.`,
          );
        }
        return repo.insertPhoto(tx, { shopId: shop.id, url, publicId });
      });
    } catch (error) {
      // The upload is useless now: remove it so it does not sit in Cloudinary.
      if (error instanceof AppError && error.code === 'PHOTO_LIMIT') {
        await destroyQuietly(imageStore, logger, [publicId]);
      }
      throw error;
    }
  }

  async function deletePhoto(userId: string, id: string): Promise<void> {
    const shop = await getOwnShop(db, userId);
    const rows = await repo.photoRows(db, [id]);
    assertOwned(rows, [id], shop.id, 'Photo');
    await repo.deletePhoto(db, id);
    await destroyQuietly(imageStore, logger, [rows[0]!.publicId]);
  }

  async function reorder(userId: string, ids: readonly string[]): Promise<ShopPhoto[]> {
    const shop = await getOwnShop(db, userId);
    if ((await repo.photoRows(db, ids)).some((row) => row.shopId !== shop.id)) throw notOwner();
    const own = new Set(await repo.shopPhotoIds(db, shop.id));
    if (own.size !== ids.length || ids.some((id) => !own.has(id))) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Send every photo of the shop exactly once');
    }
    await db.transaction((tx) => repo.setPhotoOrder(tx, ids));
    return listPhotos(db, shop.id);
  }

  return { setBrand, removeBrand, addPhoto, deletePhoto, reorder };
}

export type PhotoService = ReturnType<typeof createPhotoService>;
