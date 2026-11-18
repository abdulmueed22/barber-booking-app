import type { ApiErrorBody, UploadSignature } from '@barber/shared';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { createCloudinaryStore } from '../../lib/cloudinary';
import { runDbTests } from '../../test/db';
import { FakeImageStore } from '../../test/fake-image-store';
import { createShopFor, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers } from '../../test/users';

const PREFIX = 'test+uploads-';
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const appWithStore = () => testApp({ imageStore: new FakeImageStore() });

describe.skipIf(!runDbTests)('POST /api/v1/uploads/signature (real database)', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('barber gets signature for gallery', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    const shop = await createShopFor(user);
    const res = await request(appWithStore())
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'gallery' });

    expect(res.status).toBe(200);
    expect((res.body as UploadSignature).folder).toBe(`barber-booking/shops/${shop.id}/gallery`);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('401 without login', async () => {
    const res = await request(appWithStore())
      .post('/api/v1/uploads/signature')
      .send({ purpose: 'logo' });
    expect(res.status).toBe(401);
  });

  it('403 for customer', async () => {
    const user = await createTestUser(PREFIX, 'customer');
    const res = await request(appWithStore())
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'logo' });
    expect(res.status).toBe(403);
    expect(errorOf(res).code).toBe('FORBIDDEN');
  });

  it('403 for admin', async () => {
    const user = await createTestUser(PREFIX, 'admin');
    const res = await request(appWithStore())
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'logo' });
    expect(res.status).toBe(403);
  });

  it('404 NO_SHOP before shop exists', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    const res = await request(appWithStore())
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'cover' });
    expect(res.status).toBe(404);
    expect(errorOf(res).code).toBe('NO_SHOP');
  });

  it('400 for unknown purpose', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    await createShopFor(user);
    const res = await request(appWithStore())
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'avatar' });
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
  });

  it('503 when store not configured', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    await createShopFor(user);
    const res = await request(testApp({ imageStore: createCloudinaryStore(undefined) }))
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'logo' });
    expect(res.status).toBe(503);
    expect(errorOf(res).code).toBe('UPLOADS_UNAVAILABLE');
  });

  it('429 after 30 signatures in a minute', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    const app = testApp({ imageStore: createCloudinaryStore(undefined) });
    // The limiter runs before the shop lookup, so 503s still count and no DB round trip is needed.
    for (let i = 0; i < 30; i += 1) {
      const res = await request(app)
        .post('/api/v1/uploads/signature')
        .set('Cookie', user.cookie)
        .send({ purpose: 'logo' });
      expect(res.status).toBe(503);
    }
    const res = await request(app)
      .post('/api/v1/uploads/signature')
      .set('Cookie', user.cookie)
      .send({ purpose: 'logo' });
    expect(res.status).toBe(429);
    expect(errorOf(res).code).toBe('RATE_LIMITED');
  });
});
