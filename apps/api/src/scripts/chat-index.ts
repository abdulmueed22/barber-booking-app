/* eslint-disable no-console -- CLI script: prints a summary */
/**
 * `npm run chat:index -w @barber/api` (tasks 10.3, 10.9): indexes every knowledge-base document that is waiting or
 * failed, then every public shop, with the configured models. Run it after `npm run db:seed`. Uses AI quota.
 */
import { inArray } from 'drizzle-orm';
import { env } from '../config/env';
import { db, pool } from '../db/client';
import { kbDocuments } from '../db/schema';
import { createLlm } from '../lib/llm';
import { logger } from '../lib/logger';
import { listIndexableShopIds } from '../modules/chat/repository';
import { createChatRuntime } from '../modules/chat/runtime';

const chat = createChatRuntime({ db, llm: createLlm(env, logger), logger });
if (!chat.llm.enabled) {
  console.error(
    'The chatbot is not configured: set GOOGLE_API_KEY and LLM_MODEL (or LLM_PROVIDER=fake).',
  );
  process.exit(1);
}
const docs = await db
  .select({ id: kbDocuments.id, title: kbDocuments.title })
  .from(kbDocuments)
  .where(inArray(kbDocuments.status, ['processing', 'failed']));
for (const doc of docs) {
  console.log(`KB   ${doc.title}: ${await chat.ingest.indexKbDocument(doc.id)}`);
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
