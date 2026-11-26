/**
 * Minimal Server-Sent Events parser for the chat stream (task 10.6). `EventSource` cannot POST, so the widget reads
 * `fetch().body` and feeds the chunks here. Frames may be split across chunks; comment lines (`: ping`) are skipped.
 */
export type SseMessage = { event: string; data: string };

export function createSseParser(onMessage: (message: SseMessage) => void) {
  let buffer = '';

  function flushFrame(frame: string) {
    let event = 'message';
    const data: string[] = [];
    for (const line of frame.split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length > 0) onMessage({ event, data: data.join('\n') });
  }

  return {
    push(chunk: string) {
      buffer += chunk.replace(/\r\n?/g, '\n');
      let end = buffer.indexOf('\n\n');
      while (end !== -1) {
        flushFrame(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        end = buffer.indexOf('\n\n');
      }
    },
    /** Parses a last frame that had no blank line after it. */
    end() {
      if (buffer.trim()) flushFrame(buffer);
      buffer = '';
    },
  };
}

/** Reads a fetch body to the end, calling `onMessage` for each event. */
export async function readSse(
  body: ReadableStream<Uint8Array>,
  onMessage: (message: SseMessage) => void,
): Promise<void> {
  const parser = createSseParser(onMessage);
  const reader = body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parser.push(decoder.decode(value, { stream: true }));
  }
  parser.push(decoder.decode());
  parser.end();
}
