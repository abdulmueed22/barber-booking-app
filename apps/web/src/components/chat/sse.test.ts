import { describe, expect, it } from 'vitest';
import { createSseParser, readSse, type SseMessage } from './sse';

describe('createSseParser', () => {
  it('handles frames split across chunks, several events per chunk and pings', () => {
    const got: SseMessage[] = [];
    const parser = createSseParser((m) => got.push(m));
    parser.push('event: meta\ndata: {"sessionId":"s"}\n\nevent: tok');
    parser.push('en\ndata: {"text":"Hel');
    parser.push('lo"}\n\n: ping\n\nevent: done\r\ndata: {}\r\n\r\n');
    expect(got).toEqual([
      { event: 'meta', data: '{"sessionId":"s"}' },
      { event: 'token', data: '{"text":"Hello"}' },
      { event: 'done', data: '{}' },
    ]);
  });

  it('parses a last frame without a trailing blank line on end()', () => {
    const got: SseMessage[] = [];
    const parser = createSseParser((m) => got.push(m));
    parser.push('event: done\ndata: {}');
    expect(got).toHaveLength(0);
    parser.end();
    expect(got).toEqual([{ event: 'done', data: '{}' }]);
  });
});

describe('readSse', () => {
  it('reads a fetch body to the end, including multi-byte characters split between chunks', async () => {
    const bytes = new TextEncoder().encode('event: token\ndata: {"text":"é"}\n\n');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 27));
        controller.enqueue(bytes.slice(27));
        controller.close();
      },
    });
    const got: SseMessage[] = [];
    await readSse(body, (m) => got.push(m));
    expect(got).toEqual([{ event: 'token', data: '{"text":"é"}' }]);
  });
});
