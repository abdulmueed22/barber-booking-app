import { describe, expect, it } from 'vitest';
import { createCloudinaryStore } from '../../lib/cloudinary';
import { AppError } from '../../lib/errors';
import { FakeImageStore } from '../../test/fake-image-store';
import { shopFolder, verifyImage } from './service';

const SHOP = '11111111-1111-4111-8111-111111111111';
const folder = shopFolder(SHOP, 'gallery');

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return error instanceof AppError ? error.code : 'UNKNOWN';
  }
  return undefined;
}

describe('shopFolder', () => {
  it('signature folder uses own shop and purpose', () => {
    expect(shopFolder(SHOP, 'logo')).toBe(`barber-booking/shops/${SHOP}/logo`);
  });
});

describe('verifyImage', () => {
  it('verifyImage rejects id outside folder', async () => {
    const store = new FakeImageStore();
    const id = store.add(`barber-booking/shops/other/gallery/a`);
    expect(await codeOf(verifyImage(store, id, folder))).toBe('INVALID_IMAGE');
    expect(store.destroyed).toEqual([]);
  });

  it('verifyImage rejects a missing asset', async () => {
    expect(await codeOf(verifyImage(new FakeImageStore(), `${folder}/nope`, folder))).toBe(
      'INVALID_IMAGE',
    );
  });

  it('verifyImage rejects gif', async () => {
    const store = new FakeImageStore();
    const id = store.add(`${folder}/anim`, { format: 'gif' });
    expect(await codeOf(verifyImage(store, id, folder))).toBe('INVALID_IMAGE');
    expect(store.destroyed).toEqual([id]);
  });

  it('verifyImage rejects 6 MB and destroys it', async () => {
    const store = new FakeImageStore();
    const id = store.add(`${folder}/big`, { bytes: 6 * 1024 * 1024 });
    expect(await codeOf(verifyImage(store, id, folder))).toBe('INVALID_IMAGE');
    expect(store.destroyed).toEqual([id]);
  });

  it('verifyImage returns secure url', async () => {
    const store = new FakeImageStore();
    const id = store.add(`${folder}/ok`, { format: 'webp' });
    await expect(verifyImage(store, id, folder)).resolves.toBe(
      `https://res.cloudinary.com/test/image/upload/${id}.jpg`,
    );
  });

  it('answers 503 when uploads are not configured', async () => {
    expect(await codeOf(verifyImage(createCloudinaryStore(undefined), `${folder}/x`, folder))).toBe(
      'UPLOADS_UNAVAILABLE',
    );
  });
});

describe('createCloudinaryStore', () => {
  it('signs folder, timestamp and allowed formats without exposing the secret', () => {
    const store = createCloudinaryStore({ cloudName: 'demo', apiKey: '123', apiSecret: 'shh' });
    const signature = store.signUpload({ folder });
    expect(signature).toMatchObject({
      cloudName: 'demo',
      apiKey: '123',
      folder,
      allowedFormats: 'jpg,png,webp',
      maxBytes: 5 * 1024 * 1024,
    });
    expect(signature.signature).toMatch(/^[0-9a-f]{40}$/);
    expect(JSON.stringify(signature)).not.toContain('shh');
  });
});
