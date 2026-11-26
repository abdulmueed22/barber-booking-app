/** RAG chatbot limits (Phase 10, ARCHITECTURE §11). */
export const CHAT_QUESTION_MAX = 500;
/** Turns of history the server uses to rewrite a follow-up question. */
export const CHAT_HISTORY_TURNS = 6;
/** Messages the widget keeps and shows (FR-BOT-06). */
export const CHAT_WIDGET_KEEP = 10;

/** Knowledge-base uploads: one file, up to 2 MB, Markdown, text or PDF. */
export const KB_MAX_BYTES = 2 * 1024 * 1024;
export const KB_EXTENSIONS = ['.md', '.txt', '.pdf'] as const;
export const KB_MIME_TYPES = ['text/markdown', 'text/plain', 'application/pdf'] as const;
export type KbMimeType = (typeof KB_MIME_TYPES)[number];

/** Fixed reply when nothing relevant is found (FR-BOT-05). */
export const CHAT_FALLBACK_TEXT =
  "I don't know the answer to that yet. The Help centre may have it.";
/** Shown when every model provider is down or out of quota (spec 10 §4, 10.5 rule 13). */
export const CHAT_DOWN_MESSAGE = 'The chatbot is down right now. Please try again later.';
