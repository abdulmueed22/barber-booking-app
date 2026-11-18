import type { UploadPurpose, UploadSignature } from '@barber/shared';
import { IMAGE_FORMATS, IMAGE_MAX_BYTES } from '@barber/shared';
import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import { uploadsUnavailable, type ImageStore } from '../../lib/cloudinary';
import { AppError } from '../../lib/errors';
import { getOwnShop } from '../shops/ownership';

/** Every image of a shop lives under this folder; the API never trusts a folder from the client. */
export const shopFolder = (shopId: string, purpose: UploadPurpose) =>
  `barber-booking/shops/${shopId}/${purpose}`;

const invalidImage = (message: string) => new AppError(400, 'INVALID_IMAGE', message);

/**
 * Checks an uploaded asset before its URL is saved: inside `folder`, exists, JPG/PNG/WebP, at most 5 MB.
 * A real asset that fails is destroyed. Returns Cloudinary's `secure_url`, never a client URL.
 */
export async function verifyImage(
  store: ImageStore,
  publicId: string,
  folder: string,
): Promise<string> {
  if (!store.configured) throw uploadsUnavailable();
  if (!publicId.startsWith(`${folder}/`)) {
    throw invalidImage('This image was not uploaded for this shop');
  }
  const image = await store.getImage(publicId);
  if (!image) throw invalidImage('This image could not be found. Upload it again.');
  const format = image.format.toLowerCase();
  if (!(IMAGE_FORMATS as readonly string[]).includes(format)) {
    await store.destroy(publicId);
    throw invalidImage('Use a JPG, PNG or WebP image');
  }
  if (image.bytes > IMAGE_MAX_BYTES) {
    await store.destroy(publicId);
    throw invalidImage('This image is larger than 5 MB');
  }
  return image.secureUrl;
}

/** Deletes Cloudinary assets after the DB change committed. A failure is logged, never thrown. */
export async function destroyQuietly(
  store: ImageStore,
  logger: Logger,
  publicIds: readonly (string | null | undefined)[],
): Promise<void> {
  for (const publicId of publicIds) {
    if (!publicId || !store.configured) continue;
    try {
      await store.destroy(publicId);
    } catch (error) {
      logger.warn(
        { publicId, message: error instanceof Error ? error.message : String(error) },
        'Cloudinary delete failed',
      );
    }
  }
}

export function createUploadService({ db, imageStore }: { db: Db; imageStore: ImageStore }) {
  async function sign(userId: string, purpose: UploadPurpose): Promise<UploadSignature> {
    if (!imageStore.configured) throw uploadsUnavailable();
    const shop = await getOwnShop(db, userId);
    return imageStore.signUpload({ folder: shopFolder(shop.id, purpose) });
  }
  return { sign };
}

export type UploadService = ReturnType<typeof createUploadService>;
