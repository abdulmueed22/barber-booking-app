import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHUNK_OVERLAP, CHUNK_SIZE, kbMimeTypeOf, loadText, splitText, withTitle } from './loaders';

const fixture = (name: string) =>
  readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name));

describe('loadText', () => {
  it('loads Markdown and text, stripping the BOM and normalising newlines', async () => {
    const md = await loadText({
      buffer: Buffer.from('\uFEFF# FAQ\r\n\r\n\r\n\r\nQ: Hi?\r\nA: Yes.  \r\n'),
      filename: 'faq.md',
    });
    expect(md).toEqual({ text: '# FAQ\n\nQ: Hi?\nA: Yes.', mimeType: 'text/markdown' });
    const txt = await loadText({ buffer: Buffer.from('plain'), filename: 'Notes.TXT' });
    expect(txt.mimeType).toBe('text/plain');
  });

  it('loads every page of a PDF', async () => {
    const { text, mimeType } = await loadText({
      buffer: await fixture('faq.pdf'),
      filename: 'faq.pdf',
    });
    expect(mimeType).toBe('application/pdf');
    expect(text).toContain('How do I cancel a booking?');
    expect(text).toContain('You pay at the shop.');
  });

  it('a PDF with no text → KB_EMPTY', async () => {
    await expect(
      loadText({ buffer: await fixture('blank.pdf'), filename: 'blank.pdf' }),
    ).rejects.toMatchObject({ status: 400, code: 'KB_EMPTY' });
  });

  it('an empty text file → KB_EMPTY', async () => {
    await expect(
      loadText({ buffer: Buffer.from(' \n\n '), filename: 'a.txt' }),
    ).rejects.toMatchObject({ code: 'KB_EMPTY' });
  });

  it('refuses other extensions and content that does not match the extension', async () => {
    expect(() => kbMimeTypeOf('notes.docx')).toThrow(/Markdown/);
    await expect(
      loadText({ buffer: Buffer.from('MZ\u0090\u0000binary'), filename: 'tool.pdf' }),
    ).rejects.toMatchObject({ code: 'KB_FILE_TYPE' });
    await expect(
      loadText({ buffer: Buffer.from([0xff, 0xfe, 0x00, 0x41]), filename: 'bad.txt' }),
    ).rejects.toMatchObject({ code: 'KB_FILE_TYPE' });
  });
});

describe('splitText', () => {
  it('keeps chunks within 1000 characters with overlap between neighbours', async () => {
    const text = Array.from(
      { length: 60 },
      (_, i) => `Sentence number ${i} talks about haircuts.`,
    ).join(' ');
    const chunks = await splitText(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(CHUNK_SIZE);
    const tail = chunks[0]!.slice(-CHUNK_OVERLAP / 2);
    expect(chunks[1]).toContain(tail.trim().split(' ').slice(-2).join(' '));
  });

  it('splits Q&A text at question boundaries', async () => {
    const qa = Array.from(
      { length: 30 },
      (_, i) => `Q: Question ${i}?\nA: ${'answer '.repeat(10)}`,
    ).join('\n');
    const chunks = await splitText(qa);
    for (const c of chunks) expect(c.startsWith('Q: ')).toBe(true);
  });

  it('each stored chunk starts with the title', () => {
    expect(withTitle('FAQ', 'Q: hi')).toBe('FAQ\n\nQ: hi');
  });
});
