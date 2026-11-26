import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadText } from '../../modules/chat/loaders';
import type { DbTx } from '../client';
import { kbDocuments } from '../schema';

/** The chatbot's demo knowledge base: the Q&A PDF at the repo root (task 10.9). */
export const KB_PDF = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../../../barber-booking-qna.pdf',
);
export const KB_TITLE = 'Barber Booking - Questions and Answers';

/**
 * Stores the PDF's text as the one knowledge-base document, waiting to be indexed. The seed never calls Gemini;
 * `npm run chat:index -w @barber/api` embeds it. Skipped when the PDF is missing.
 */
export async function seedKnowledgeBase(tx: DbTx, adminId: string): Promise<void> {
  if (!existsSync(KB_PDF)) return;
  const { text, mimeType } = await loadText({
    buffer: await readFile(KB_PDF),
    filename: path.basename(KB_PDF),
  });
  await tx.insert(kbDocuments).values({
    title: KB_TITLE,
    content: text,
    mimeType,
    status: 'processing',
    showInHelp: true,
    uploadedBy: adminId,
  });
}
