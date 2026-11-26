import path from 'node:path';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { KB_EXTENSIONS, type KbMimeType } from '@barber/shared';
import { extractText } from 'unpdf';
import { AppError } from '../../lib/errors';

/** Knowledge-base file → plain text, and text → chunks (task 10.2, ARCHITECTURE §11). */

export const CHUNK_SIZE = 1000;
export const CHUNK_OVERLAP = 150;
/** A source with more chunks than this is refused ("split it into smaller files"). */
export const MAX_CHUNKS_PER_SOURCE = 400;

export type UploadedFile = { buffer: Buffer; filename: string; mimeType?: string };

const fileTypeError = () =>
  new AppError(400, 'KB_FILE_TYPE', 'Upload a Markdown (.md), text (.txt) or PDF (.pdf) file');
export const emptyError = () =>
  new AppError(400, 'KB_EMPTY', 'No text could be read from this file');

/** The stored MIME type, decided by the extension (the browser's type is not trusted). */
export function kbMimeTypeOf(filename: string): KbMimeType {
  const ext = path.extname(filename).toLowerCase();
  if (!(KB_EXTENSIONS as readonly string[]).includes(ext)) throw fileTypeError();
  if (ext === '.pdf') return 'application/pdf';
  return ext === '.md' ? 'text/markdown' : 'text/plain';
}

/** Collapses Windows newlines and long blank runs, and trims. */
export function normaliseText(text: string): string {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

/**
 * Reads the text of an uploaded file. The extension decides the loader and the content must match it:
 * a PDF starts with `%PDF-`, Markdown and text must be valid UTF-8 without NUL bytes.
 */
export async function loadText(
  file: UploadedFile,
): Promise<{ text: string; mimeType: KbMimeType }> {
  const mimeType = kbMimeTypeOf(file.filename);
  let text: string;
  if (mimeType === 'application/pdf') {
    if (file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw fileTypeError();
    try {
      const { text: pages } = await extractText(new Uint8Array(file.buffer), { mergePages: false });
      text = pages.join('\n\n');
    } catch {
      throw fileTypeError();
    }
  } else {
    try {
      text = utf8.decode(file.buffer);
    } catch {
      throw fileTypeError();
    }
    if (text.includes('\u0000')) throw fileTypeError();
  }
  const normalised = normaliseText(text);
  if (!normalised) throw emptyError();
  return { text: normalised, mimeType };
}

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: CHUNK_SIZE,
  chunkOverlap: CHUNK_OVERLAP,
  // Keep Markdown sections and Q&A pairs ("Q: … A: …") together where they fit.
  separators: ['\n## ', '\n### ', '\nQ: ', '\n\n', '\n', ' ', ''],
});

/** Splits text into ~1000-character chunks with 150 overlap. */
export async function splitText(text: string): Promise<string[]> {
  const chunks = await splitter.splitText(text);
  return chunks.map((c) => c.trim()).filter(Boolean);
}

/** Every stored chunk starts with its source title, so a chunk always names where it came from. */
export const withTitle = (title: string, chunk: string) => `${title}\n\n${chunk}`;
