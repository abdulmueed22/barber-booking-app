import { and, eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { db } from '../../db/client';
import { documentChunks, shops } from '../../db/schema';
import { LlmUnavailableError } from '../../lib/llm';
import { createFakeLlm } from '../../lib/llm-fake';
import { logger } from '../../lib/logger';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers } from '../../test/users';
import { createChatRuntime } from './runtime';

const PREFIX = 'chat-indexer-';

async function chunkTexts(shopId: string) {
  const rows = await db
    .select({ content: documentChunks.content })
    .from(documentChunks)
    .where(and(eq(documentChunks.sourceType, 'shop'), eq(documentChunks.sourceId, shopId)));
  return rows.map((r) => r.content).join('\n');
}

/** The barber hook queues work after the response, so poll instead of draining once. */
async function eventually(check: () => Promise<boolean>, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 200));
  }
}

async function shopTimes(shopId: string) {
  const result = await db.execute<{ due: boolean; indexed: boolean }>(sql`
    SELECT (indexed_at IS NULL OR updated_at > indexed_at) AS due, indexed_at IS NOT NULL AS indexed
    FROM shops WHERE id = ${shopId}`);
  return result.rows[0]!;
}

describe.skipIf(!runDbTests)('shop indexer (db)', () => {
  const chat = createChatRuntime({ db, llm: createFakeLlm(), logger });
  const app = () => testApp({ chat });

  afterAll(async () => {
    await chat.indexer.drain();
    await deleteTestUsers(PREFIX);
  });

  it('admin approval schedules indexing and creates chunks', async () => {
    const admin = await createTestUser(PREFIX, 'admin');
    const fx = await createPublicShop(PREFIX, {
      name: 'Indexer Approve Studio',
      city: 'Indexcity',
      status: 'pending',
      services: [{ name: 'Skin fade', price: 900 }],
    });
    const res = await request(app())
      .post(`/api/v1/admin/shops/${fx.shop.id}/approve`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    await chat.indexer.drain();
    const text = await chunkTexts(fx.shop.id);
    expect(text).toContain('Indexer Approve Studio');
    expect(text).toContain('- Skin fade: PKR 900, 30 min');
    expect((await shopTimes(fx.shop.id)).due).toBe(false);
  });

  it('editing a service updates the chunks and indexed_at', async () => {
    const fx = await createPublicShop(PREFIX, {
      name: 'Indexer Edit Studio',
      city: 'Indexcity',
      services: [{ name: 'Beard trim', price: 500 }],
    });
    await chat.indexer.syncNow(fx.shop.id);
    const res = await request(app())
      .patch(`/api/v1/barber/services/${fx.serviceIds[0]}`)
      .set('Cookie', fx.user.cookie)
      .send({ price: 650 });
    expect(res.status).toBe(200);
    await eventually(async () =>
      (await chunkTexts(fx.shop.id)).includes('- Beard trim: PKR 650, 30 min'),
    );
    await chat.indexer.drain();
    expect((await shopTimes(fx.shop.id)).due).toBe(false);
  });

  it('suspending a shop removes its chunks', async () => {
    const admin = await createTestUser(PREFIX, 'admin');
    const fx = await createPublicShop(PREFIX, {
      name: 'Indexer Suspend Studio',
      city: 'Indexcity',
    });
    await chat.indexer.syncNow(fx.shop.id);
    expect(await chunkTexts(fx.shop.id)).not.toBe('');
    const res = await request(app())
      .post(`/api/v1/admin/shops/${fx.shop.id}/suspend`)
      .set('Cookie', admin.cookie)
      .send({ reason: 'Repeated no-shows reported' });
    expect(res.status).toBe(200);
    await chat.indexer.drain();
    expect(await chunkTexts(fx.shop.id)).toBe('');
  });

  it('deactivating the owner removes the chunks; reactivating brings them back', async () => {
    const admin = await createTestUser(PREFIX, 'admin');
    const fx = await createPublicShop(PREFIX, { name: 'Indexer Owner Studio', city: 'Indexcity' });
    await chat.indexer.syncNow(fx.shop.id);
    const off = await request(app())
      .patch(`/api/v1/admin/users/${fx.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ isActive: false, reason: 'Spam account' });
    expect(off.status).toBe(200);
    await chat.indexer.drain();
    expect(await chunkTexts(fx.shop.id)).toBe('');
    const on = await request(app())
      .patch(`/api/v1/admin/users/${fx.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ isActive: true });
    expect(on.status).toBe(200);
    await chat.indexer.drain();
    expect(await chunkTexts(fx.shop.id)).toContain('Indexer Owner Studio');
  });

  it('reindexDue indexes shops changed since their last indexing', async () => {
    const fx = await createPublicShop(PREFIX, { name: 'Indexer Due Studio', city: 'Indexcity' });
    await chat.indexer.syncNow(fx.shop.id);
    await db
      .update(shops)
      .set({ name: 'Indexer Due Studio Renamed', updatedAt: sql`now()` })
      .where(eq(shops.id, fx.shop.id));
    expect((await shopTimes(fx.shop.id)).due).toBe(true);
    const result = await chat.indexer.reindexDue({ onlyShopIds: [fx.shop.id] });
    expect(result.indexed).toBe(1);
    expect(result.failed).toBe(0);
    expect(await chunkTexts(fx.shop.id)).toContain('Indexer Due Studio Renamed');
    expect((await shopTimes(fx.shop.id)).due).toBe(false);
  });

  it('reindexDue sweeps chunks of shops that are not public', async () => {
    const fx = await createPublicShop(PREFIX, { name: 'Indexer Sweep Studio', city: 'Indexcity' });
    await chat.indexer.syncNow(fx.shop.id);
    // Status changed behind the indexer's back (a missed hook).
    await db.update(shops).set({ status: 'suspended' }).where(eq(shops.id, fx.shop.id));
    const result = await chat.indexer.reindexDue({ onlyShopIds: [] });
    expect(result.removed).toBeGreaterThanOrEqual(1);
    expect(await chunkTexts(fx.shop.id)).toBe('');
  });

  it('an edit made while embedding is caught by the next run', async () => {
    const fx = await createPublicShop(PREFIX, { name: 'Indexer Race Studio', city: 'Indexcity' });
    const base = createFakeLlm();
    const racing = createChatRuntime({
      db,
      logger,
      llm: createFakeLlm({
        overrides: {
          embedDocuments: async (texts) => {
            await db
              .update(shops)
              .set({ updatedAt: sql`now()` })
              .where(eq(shops.id, fx.shop.id));
            return base.embedDocuments(texts);
          },
        },
      }),
    });
    expect(await racing.indexer.syncNow(fx.shop.id)).toBe('indexed');
    const times = await shopTimes(fx.shop.id);
    expect(times.indexed).toBe(true);
    expect(times.due).toBe(true);
  });

  it('an indexing failure never fails the barber request', async () => {
    const fx = await createPublicShop(PREFIX, { name: 'Indexer Fail Studio', city: 'Indexcity' });
    const failing = createChatRuntime({
      db,
      logger,
      llm: createFakeLlm({
        overrides: {
          embedDocuments: () => Promise.reject(new LlmUnavailableError('quota', 'gemini')),
        },
      }),
    });
    const res = await request(testApp({ chat: failing }))
      .patch(`/api/v1/barber/services/${fx.serviceIds[0]}`)
      .set('Cookie', fx.user.cookie)
      .send({ price: 700 });
    expect(res.status).toBe(200);
    await failing.indexer.drain();
    expect((await shopTimes(fx.shop.id)).due).toBe(true);
  });
});
