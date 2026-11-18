import type { UploadSignature } from '@barber/shared';
import { IMAGE_MAX_BYTES } from '@barber/shared';
import type { ImageStore, StoredImage } from '../lib/cloudinary';

/** In-memory image store. Tests "upload" with `add` and inspect `destroyed`. */
export class FakeImageStore implements ImageStore {
  readonly configured = true;
  readonly images = new Map<string, StoredImage>();
  readonly destroyed: string[] = [];
  /** Set to make every `destroy` reject, to test that a failed delete is only logged. */
  failDestroy = false;

  add(publicId: string, image: Partial<StoredImage> = {}): string {
    this.images.set(publicId, {
      secureUrl: `https://res.cloudinary.com/test/image/upload/${publicId}.jpg`,
      bytes: 100_000,
      format: 'jpg',
      ...image,
    });
    return publicId;
  }

  signUpload({ folder }: { folder: string }): UploadSignature {
    return {
      cloudName: 'test',
      apiKey: 'test-key',
      timestamp: Math.floor(Date.now() / 1000),
      folder,
      allowedFormats: 'jpg,png,webp',
      signature: 'fake-signature',
      maxBytes: IMAGE_MAX_BYTES,
    };
  }

  getImage(publicId: string): Promise<StoredImage | null> {
    return Promise.resolve(this.images.get(publicId) ?? null);
  }

  destroy(publicId: string): Promise<void> {
    if (this.failDestroy) return Promise.reject(new Error('Cloudinary is down'));
    this.images.delete(publicId);
    this.destroyed.push(publicId);
    return Promise.resolve();
  }
}
