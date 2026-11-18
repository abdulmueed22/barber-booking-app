import type { UploadSignature } from '@barber/shared';
import { IMAGE_FORMATS, IMAGE_MAX_BYTES } from '@barber/shared';
import { v2 as cloudinary } from 'cloudinary';
import { AppError } from './errors';

export type StoredImage = { secureUrl: string; bytes: number; format: string };

/**
 * Where shop images live. The real store wraps Cloudinary; tests inject a fake (AppDeps.imageStore).
 * File bytes never pass through the API: the browser uploads to Cloudinary with a signature from here.
 */
export interface ImageStore {
  readonly configured: boolean;
  signUpload(params: { folder: string }): UploadSignature;
  /** Asset details from the Admin API, or null when it does not exist. */
  getImage(publicId: string): Promise<StoredImage | null>;
  destroy(publicId: string): Promise<void>;
}

export const uploadsUnavailable = () =>
  new AppError(503, 'UPLOADS_UNAVAILABLE', 'Image uploads are not set up yet');

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

/** Signed browser uploads are limited to these formats by Cloudinary itself. */
const ALLOWED_FORMATS = IMAGE_FORMATS.join(',');

function httpCode(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const direct = (error as { http_code?: unknown }).http_code;
  if (typeof direct === 'number') return direct;
  const nested = (error as { error?: { http_code?: unknown } }).error?.http_code;
  return typeof nested === 'number' ? nested : undefined;
}

/** The Cloudinary store, or one that answers 503 UPLOADS_UNAVAILABLE when the keys are missing. */
export function createCloudinaryStore(config: CloudinaryConfig | undefined): ImageStore {
  if (!config) {
    return {
      configured: false,
      signUpload: () => {
        throw uploadsUnavailable();
      },
      getImage: () => Promise.reject(uploadsUnavailable()),
      destroy: () => Promise.reject(uploadsUnavailable()),
    };
  }

  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });

  return {
    configured: true,
    signUpload({ folder }) {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = cloudinary.utils.api_sign_request(
        { folder, timestamp, allowed_formats: ALLOWED_FORMATS },
        config.apiSecret,
      );
      return {
        cloudName: config.cloudName,
        apiKey: config.apiKey,
        timestamp,
        folder,
        allowedFormats: ALLOWED_FORMATS,
        signature,
        maxBytes: IMAGE_MAX_BYTES,
      };
    },
    async getImage(publicId) {
      try {
        const resource = (await cloudinary.api.resource(publicId)) as {
          secure_url: string;
          bytes: number;
          format: string;
        };
        return { secureUrl: resource.secure_url, bytes: resource.bytes, format: resource.format };
      } catch (error) {
        if (httpCode(error) === 404) return null;
        throw error;
      }
    },
    async destroy(publicId) {
      await cloudinary.uploader.destroy(publicId, { invalidate: true });
    },
  };
}
