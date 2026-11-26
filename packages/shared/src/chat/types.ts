/** A source chip under a chatbot answer. `n` matches the `[n]` markers in the text. */
export type ChatSource = { n: number; title: string; url: string | null; type: 'kb' | 'shop' };

/** Server-sent events of `POST /api/v1/chat`, in order: meta, token*, sources, done — or error. */
export type ChatStreamEvent =
  | { event: 'meta'; data: { sessionId: string; questionId: string } }
  | { event: 'token'; data: { text: string } }
  | { event: 'sources'; data: ChatSource[] }
  | { event: 'done'; data: { messageId: string; unanswered: boolean } }
  | { event: 'error'; data: { code: 'CHAT_UNAVAILABLE'; message: string } };

/** `GET /api/v1/chat/status`. */
export type ChatStatus = { enabled: boolean; available: boolean };

/** `GET /api/v1/kb/help`: the knowledge-base documents shown on /help (task 10.7). */
export type HelpDocument = { id: string; title: string; content: string; updatedAt: string };
