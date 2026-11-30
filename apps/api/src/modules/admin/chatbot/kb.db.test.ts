import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AdminKbDocument, AdminKbList } from '@barber/shared';
import { and, eq, ne } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db, pool } from '../../../db/client';
import { adminLogs, documentChunks, kbDocuments } from '../../../db/schema';
import { LlmUnavailableError } from '../../../lib/llm';
import { createFakeLlm } from '../../../lib/llm-fake';
import { logger } from '../../../lib/logger';
import { runDbTests } from '../../../test/db';
import { codeOf } from '../../../test/http';
import { testApp } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';
import { createChatRuntime, type ChatRuntime } from '../../chat/runtime';

const PREFIX = 'test+admin-kb-';
const fixture = (name: string) =>
  readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../chat/fixtures', name));

let admin: TestUser;
let customer: TestUser;
let barber: TestUser;

function runtime(overrides: Parameters<typeof createFakeLlm>[0] = {}): ChatRuntime {
  const chat = createChatRuntime({ db, llm: createFakeLlm(overrides), logger });
  // Never index the dev database's real shops from these tests.
  chat.indexer.reindexAll = () => Promise.resolve(3);
  return chat;
}

const upload = (
  chat: ChatRuntime,
  file: Buffer,
  filename: string,
  fields: Record<string, string> = {},
) => {
  let req = request(testApp({ chat }))
    .post('/api/v1/admin/chatbot/kb')
    .set('Cookie', admin.cookie)
    .attach('file', file, filename);
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req;
};

async function allKb() {
  return db
    .select({ id: kbDocuments.id, status: kbDocuments.status, title: kbDocuments.title })
    .from(kbDocuments);
}
async function kbChunkSources() {
  const rows = await db
    .selectDistinct({ id: documentChunks.sourceId })
    .from(documentChunks)
    .where(eq(documentChunks.sourceType, 'kb'));
  return rows.map((r) => r.id);
}
async function logsOf(action: string, targetId: string) {
  return db
    .select({ id: adminLogs.id, details: adminLogs.details })
    .from(adminLogs)
    .where(and(eq(adminLogs.action, action), eq(adminLogs.targetId, targetId)));
}

describe.skipIf(!runDbTests)('admin knowledge base (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin');
    customer = await createTestUser(PREFIX, 'customer');
    barber = await createTestUser(PREFIX, 'barber');
  });
  // The knowledge base holds one document, so every test starts from an empty one.
  beforeEach(async () => {
    await db.delete(documentChunks).where(eq(documentChunks.sourceType, 'kb'));
    await db.delete(kbDocuments);
  });
  afterAll(async () => {
    await db.delete(documentChunks).where(eq(documentChunks.sourceType, 'kb'));
    await db.delete(kbDocuments);
    await deleteTestUsers(PREFIX);
  });

  it('upload md → 202 processing, then indexed with chunks', async () => {
    const chat = runtime();
    const res = await upload(
      chat,
      Buffer.from('# FAQ\n\nQ: How do I cancel?\nA: From My bookings.'),
      'faq.md',
    );
    expect(res.status).toBe(202);
    const doc = res.body as AdminKbDocument;
    expect(doc).toMatchObject({
      title: 'faq',
      status: 'processing',
      mimeType: 'text/markdown',
      showInHelp: true,
      uploadedBy: { id: admin.id, name: admin.name },
    });
    await chat.indexer.drain();
    const [row] = await db.select().from(kbDocuments).where(eq(kbDocuments.id, doc.id));
    expect(row).toMatchObject({ status: 'indexed', chunkCount: 1 });
    expect(await kbChunkSources()).toEqual([doc.id]);
  });

  it('upload a pdf with a title and hidden from help', async () => {
    const chat = runtime();
    const res = await upload(chat, await fixture('faq.pdf'), 'faq.pdf', {
      title: 'Policies',
      showInHelp: 'false',
    });
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({
      title: 'Policies',
      mimeType: 'application/pdf',
      showInHelp: false,
    });
    await chat.indexer.drain();
    const [chunk] = await db
      .select({ metadata: documentChunks.metadata, content: documentChunks.content })
      .from(documentChunks)
      .where(eq(documentChunks.sourceId, (res.body as AdminKbDocument).id));
    expect(chunk!.metadata.url).toBeUndefined();
    expect(chunk!.content).toContain('You pay at the shop');
  });

  it('a second upload replaces the first: old row and old chunks are gone', async () => {
    const chat = runtime();
    const first = await upload(chat, Buffer.from('Old answer about parking.'), 'old.txt');
    await chat.indexer.drain();
    const second = await upload(chat, Buffer.from('New answer about payments.'), 'new.txt');
    expect(second.status).toBe(202);
    // The old document still answers while the new one indexes.
    expect((await allKb()).map((d) => d.id).sort()).toEqual(
      [(first.body as AdminKbDocument).id, (second.body as AdminKbDocument).id].sort(),
    );
    await chat.indexer.drain();
    const docs = await allKb();
    expect(docs).toEqual([
      { id: (second.body as AdminKbDocument).id, status: 'indexed', title: 'new' },
    ]);
    expect(await kbChunkSources()).toEqual([(second.body as AdminKbDocument).id]);
    const logs = await logsOf('kb.replace', (second.body as AdminKbDocument).id);
    expect(logs).toHaveLength(1);
    expect(logs[0]!.details).toMatchObject({ label: 'new', replaced: ['old'] });
  });

  it('a failed second upload keeps the first document live', async () => {
    const ok = runtime();
    const first = await upload(ok, Buffer.from('Answer that must survive.'), 'keep.txt');
    await ok.indexer.drain();
    const broken = runtime({
      overrides: {
        embedDocuments: () => Promise.reject(new LlmUnavailableError('quota', 'gemini')),
      },
    });
    const second = await upload(broken, Buffer.from('This one fails.'), 'fail.txt');
    await broken.indexer.drain();
    const docs = await allKb();
    expect(docs.find((d) => d.id === (first.body as AdminKbDocument).id)?.status).toBe('indexed');
    expect(docs.find((d) => d.id === (second.body as AdminKbDocument).id)?.status).toBe('failed');
    expect(await kbChunkSources()).toEqual([(first.body as AdminKbDocument).id]);
  });

  it('upload while another is processing → 409 KB_BUSY', async () => {
    await db.insert(kbDocuments).values({ title: 'Busy', content: 'x', status: 'processing' });
    const res = await upload(runtime(), Buffer.from('text'), 'a.txt');
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('KB_BUSY');
  });

  it('two parallel uploads → one 202 and one 409', async () => {
    const chat = runtime();
    const results = await Promise.all([
      upload(chat, Buffer.from('first parallel'), 'p1.txt'),
      upload(chat, Buffer.from('second parallel'), 'p2.txt'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([202, 409]);
    await chat.indexer.drain();
  });

  it('refuses wrong types, empty files, big files and a missing file', async () => {
    const chat = runtime();
    const exe = await upload(chat, Buffer.from('MZ\u0090\u0000binary'), 'tool.pdf');
    expect(exe.status).toBe(400);
    expect(codeOf(exe)).toBe('KB_FILE_TYPE');
    const docx = await upload(chat, Buffer.from('x'), 'notes.docx');
    expect(codeOf(docx)).toBe('KB_FILE_TYPE');
    const empty = await upload(chat, Buffer.from('  \n'), 'empty.txt');
    expect(codeOf(empty)).toBe('KB_EMPTY');
    const big = await upload(chat, Buffer.alloc(3 * 1024 * 1024, 'a'), 'big.txt');
    expect(big.status).toBe(413);
    expect(codeOf(big)).toBe('KB_FILE_TOO_LARGE');
    const none = await request(testApp({ chat }))
      .post('/api/v1/admin/chatbot/kb')
      .set('Cookie', admin.cookie)
      .field('title', 'No file');
    expect(none.status).toBe(400);
    expect(await allKb()).toHaveLength(0);
  });

  it('re-index: 202, then 409 KB_BUSY while processing; 404 unknown id', async () => {
    const chat = runtime();
    const created = await upload(chat, Buffer.from('Reindex me'), 'r.txt');
    await chat.indexer.drain();
    const id = (created.body as AdminKbDocument).id;
    const app = testApp({ chat });
    const first = await request(app)
      .post(`/api/v1/admin/chatbot/kb/${id}/reindex`)
      .set('Cookie', admin.cookie);
    expect(first.status).toBe(202);
    expect(first.body).toMatchObject({ status: 'processing' });
    const second = await request(app)
      .post(`/api/v1/admin/chatbot/kb/${id}/reindex`)
      .set('Cookie', admin.cookie);
    expect(second.status).toBe(409);
    expect(codeOf(second)).toBe('KB_BUSY');
    await chat.indexer.drain();
    const missing = await request(app)
      .post('/api/v1/admin/chatbot/kb/00000000-0000-4000-8000-000000000000/reindex')
      .set('Cookie', admin.cookie);
    expect(missing.status).toBe(404);
    expect(codeOf(missing)).toBe('KB_NOT_FOUND');
    expect(await logsOf('kb.reindex', id)).toHaveLength(1);
  });

  it('re-index with the chatbot disabled → 503 CHAT_DISABLED', async () => {
    const [row] = await db
      .insert(kbDocuments)
      .values({ title: 'Doc', content: 'x', status: 'failed' })
      .returning();
    const res = await request(testApp())
      .post(`/api/v1/admin/chatbot/kb/${row!.id}/reindex`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(503);
    expect(codeOf(res)).toBe('CHAT_DISABLED');
  });

  it('an upload with the chatbot disabled is saved and waits', async () => {
    const res = await upload(testAppChatDisabled(), Buffer.from('waits for a key'), 'w.txt');
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ status: 'processing' });
  });

  it('patch title and help flag updates the chunk metadata', async () => {
    const chat = runtime();
    const created = await upload(chat, Buffer.from('Some FAQ'), 'faq.txt');
    await chat.indexer.drain();
    const id = (created.body as AdminKbDocument).id;
    const res = await request(testApp({ chat }))
      .patch(`/api/v1/admin/chatbot/kb/${id}`)
      .set('Cookie', admin.cookie)
      .send({ title: 'Help FAQ', showInHelp: false });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: 'Help FAQ', showInHelp: false });
    const [chunk] = await db
      .select({ metadata: documentChunks.metadata })
      .from(documentChunks)
      .where(eq(documentChunks.sourceId, id));
    expect(chunk!.metadata.title).toBe('Help FAQ');
    expect(chunk!.metadata.url).toBeUndefined();
    const bad = await request(testApp({ chat }))
      .patch(`/api/v1/admin/chatbot/kb/${id}`)
      .set('Cookie', admin.cookie)
      .send({});
    expect(bad.status).toBe(400);
  });

  it('review fix: DELETE while a document is indexing → 409 KB_BUSY', async () => {
    const [row] = await db
      .insert(kbDocuments)
      .values({ title: 'Indexing', content: 'x', status: 'processing' })
      .returning({ id: kbDocuments.id });
    const res = await request(testApp({ chat: runtime() }))
      .delete(`/api/v1/admin/chatbot/kb/${row!.id}`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(409);
    expect(codeOf(res)).toBe('KB_BUSY');
    expect((await allKb()).map((d) => d.id)).toEqual([row!.id]);
  });

  it('review fix: a document deleted during its embedding never replaces the live one', async () => {
    const ok = runtime();
    const first = await upload(ok, Buffer.from('Live answer about parking.'), 'live.txt');
    await ok.indexer.drain();
    const liveId = (first.body as AdminKbDocument).id;
    // The row disappears while its embeddings are computed (e.g. deleted as stuck).
    const base = createFakeLlm();
    const racing = runtime({
      overrides: {
        // Embedding can start before the 202 reaches the test, so find the new row here, not via the response.
        embedDocuments: async (texts) => {
          await db.delete(kbDocuments).where(ne(kbDocuments.id, liveId));
          return base.embedDocuments(texts);
        },
      },
    });
    const second = await upload(racing, Buffer.from('Replacement text.'), 'new.txt');
    const newId = (second.body as AdminKbDocument).id;
    await racing.indexer.drain();
    expect(await allKb()).toEqual([{ id: liveId, status: 'indexed', title: 'live' }]);
    expect(await kbChunkSources()).toEqual([liveId]);
    expect(await logsOf('kb.replace', newId)).toHaveLength(0);
  });

  it('review fix: a failed re-index keeps the live document answering and on /help', async () => {
    const ok = runtime();
    const created = await upload(ok, Buffer.from('Q: Parking?\nA: Free parking.'), 'kb.txt');
    await ok.indexer.drain();
    const id = (created.body as AdminKbDocument).id;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const failing = runtime({
      overrides: {
        embedDocuments: async () => {
          await gate;
          throw new LlmUnavailableError('quota', 'gemini');
        },
      },
    });
    const reindex = await request(testApp({ chat: failing }))
      .post(`/api/v1/admin/chatbot/kb/${id}/reindex`)
      .set('Cookie', admin.cookie);
    expect(reindex.status).toBe(202);
    // While it re-indexes, its old chunks still answer and /help still shows it.
    const during = await request(testApp()).get('/api/v1/kb/help');
    expect((during.body as { data: { id: string }[] }).data.map((d) => d.id)).toContain(id);
    release();
    await failing.indexer.drain();
    const [row] = await db.select().from(kbDocuments).where(eq(kbDocuments.id, id));
    expect(row).toMatchObject({
      status: 'indexed',
      error: 'Could not reach the embedding service',
    });
    expect(row!.chunkCount).toBeGreaterThan(0);
    expect(await kbChunkSources()).toEqual([id]);
    const after = await request(testApp()).get('/api/v1/kb/help');
    expect((after.body as { data: { id: string }[] }).data.map((d) => d.id)).toContain(id);
  });

  it('carry-over fix: delete of a stuck document waits for the indexing transaction', async () => {
    const [row] = await db
      .insert(kbDocuments)
      .values({
        title: 'Stuck',
        content: 'x',
        status: 'processing',
        updatedAt: new Date(Date.now() - 20 * 60_000),
      })
      .returning({ id: kbDocuments.id });
    // Another connection holds the row lock, like a late indexing transaction marking it indexed.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM kb_documents WHERE id = $1 FOR UPDATE', [row!.id]);
      let settled = false;
      const pending = request(testApp({ chat: runtime() }))
        .delete(`/api/v1/admin/chatbot/kb/${row!.id}`)
        .set('Cookie', admin.cookie)
        .then((res) => {
          settled = true;
          return res;
        });
      await new Promise((r) => setTimeout(r, 1500));
      expect(settled).toBe(false);
      await client.query('COMMIT');
      const res = await pending;
      expect(res.status).toBe(204);
      expect(await allKb()).toHaveLength(0);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  });

  it('delete removes the row and its chunks; 404 the second time', async () => {
    const chat = runtime();
    const created = await upload(chat, Buffer.from('Delete me'), 'd.txt');
    await chat.indexer.drain();
    const id = (created.body as AdminKbDocument).id;
    const app = testApp({ chat });
    const res = await request(app)
      .delete(`/api/v1/admin/chatbot/kb/${id}`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(204);
    expect(await allKb()).toHaveLength(0);
    expect(await kbChunkSources()).toHaveLength(0);
    const again = await request(app)
      .delete(`/api/v1/admin/chatbot/kb/${id}`)
      .set('Cookie', admin.cookie);
    expect(again.status).toBe(404);
  });

  it('list filters by status and title, and detail shows a preview', async () => {
    const [a] = await db
      .insert(kbDocuments)
      .values([
        { title: 'Booking FAQ', content: 'B'.repeat(3000), status: 'indexed' },
        { title: 'Old policy', content: 'x', status: 'failed', error: 'No text found' },
      ])
      .returning({ id: kbDocuments.id });
    const app = testApp({ chat: runtime() });
    const failed = await request(app)
      .get('/api/v1/admin/chatbot/kb?status=failed')
      .set('Cookie', admin.cookie);
    expect((failed.body as AdminKbList).data.map((d) => d.title)).toEqual(['Old policy']);
    const search = await request(app)
      .get('/api/v1/admin/chatbot/kb?q=booking')
      .set('Cookie', admin.cookie);
    expect((search.body as AdminKbList).data.map((d) => d.title)).toEqual(['Booking FAQ']);
    const detail = await request(app)
      .get(`/api/v1/admin/chatbot/kb/${a!.id}`)
      .set('Cookie', admin.cookie);
    expect((detail.body as { contentPreview: string }).contentPreview).toHaveLength(2000);
  });

  it('re-index all shops queues them and logs one row', async () => {
    const res = await request(testApp({ chat: runtime() }))
      .post('/api/v1/admin/chatbot/reindex-shops')
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ queued: 3 });
    const [log] = await db
      .select({ details: adminLogs.details })
      .from(adminLogs)
      .where(and(eq(adminLogs.action, 'chatbot.reindex_shops'), eq(adminLogs.adminId, admin.id)));
    expect(log!.details).toMatchObject({ label: 'All shops', queued: 3 });
  });

  it('stats report the model state and knowledge-base counts', async () => {
    await db.insert(kbDocuments).values([
      { title: 'A', content: 'x', status: 'indexed' },
      { title: 'B', content: 'x', status: 'failed' },
    ]);
    const on = await request(testApp({ chat: runtime() }))
      .get('/api/v1/admin/chatbot/stats')
      .set('Cookie', admin.cookie);
    expect(on.status).toBe(200);
    expect(on.body).toMatchObject({
      enabled: true,
      available: true,
      kbDocuments: { indexed: 1, processing: 0, failed: 1 },
    });
    const off = await request(testApp())
      .get('/api/v1/admin/chatbot/stats')
      .set('Cookie', admin.cookie);
    expect(off.body).toMatchObject({ enabled: false, available: false });
  });

  it.each([
    ['get', '/api/v1/admin/chatbot/stats'],
    ['get', '/api/v1/admin/chatbot/kb'],
    ['post', '/api/v1/admin/chatbot/kb'],
    ['get', '/api/v1/admin/chatbot/kb/00000000-0000-4000-8000-000000000000'],
    ['patch', '/api/v1/admin/chatbot/kb/00000000-0000-4000-8000-000000000000'],
    ['post', '/api/v1/admin/chatbot/kb/00000000-0000-4000-8000-000000000000/reindex'],
    ['delete', '/api/v1/admin/chatbot/kb/00000000-0000-4000-8000-000000000000'],
    ['post', '/api/v1/admin/chatbot/reindex-shops'],
  ] as const)('%s %s: 401 guest, 403 customer and barber', async (method, url) => {
    const app = testApp({ chat: runtime() });
    expect((await request(app)[method](url)).status).toBe(401);
    for (const user of [customer, barber]) {
      const res = await request(app)[method](url).set('Cookie', user.cookie);
      expect(res.status).toBe(403);
      expect(codeOf(res)).toBe('FORBIDDEN');
    }
  });
});

/** An app whose chatbot has no model (the createApp default). */
function testAppChatDisabled(): ChatRuntime {
  const chat = createChatRuntime({
    db,
    logger,
    llm: { ...createFakeLlm(), enabled: false },
  });
  return chat;
}
