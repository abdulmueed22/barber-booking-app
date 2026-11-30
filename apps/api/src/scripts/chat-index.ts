/* eslint-disable no-console -- CLI script: prints a summary */
/**
 * `npm run chat:index -w @barber/api` (tasks 10.3, 10.9): indexes the newest waiting or failed knowledge-base document
 * (it replaces any other, like an upload), then every public shop. Run it after `npm run db:seed`. Uses AI quota.
 */
import { desc, inArray } from 'drizzle-orm';
import { env } from '../config/env';
import { db, pool } from '../db/client';
import { kbDocuments } from '../db/schema';
import { createLlm } from '../lib/llm';
import { logger } from '../lib/logger';
import { replaceOtherKbDocuments } from '../modules/admin/chatbot/replace';
import { listIndexableShopIds } from '../modules/chat/repository';
import { createChatRuntime } from '../modules/chat/runtime';

const chat = createChatRuntime({ db, llm: createLlm(env, logger), logger });
if (!chat.llm.enabled) {
  console.error(
    'The chatbot is not configured: set GOOGLE_API_KEY and LLM_MODEL (or LLM_PROVIDER=fake).',
  );
  process.exit(1);
}
// One active knowledge-base document: index the newest waiting one, which replaces every other (like an upload).
const [doc] = await db
  .select({ id: kbDocuments.id, title: kbDocuments.title })
  .from(kbDocuments)
  .where(inArray(kbDocuments.status, ['processing', 'failed']))
  .orderBy(desc(kbDocuments.createdAt))
  .limit(1);
if (doc) {
  const result = await chat.ingest.indexKbDocument(doc.id, replaceOtherKbDocuments());
  console.log(`KB   ${doc.title}: ${result}`);
}
let failed = 0;
for (const id of await listIndexableShopIds(db)) {
  try {
    console.log(`Shop ${id}: ${await chat.indexer.syncNow(id)}`);
  } catch (error) {
    failed += 1;
    console.log(`Shop ${id}: failed (${error instanceof Error ? error.name : 'error'})`);
  }
}
await pool.end();
process.exit(failed ? 1 : 0);
