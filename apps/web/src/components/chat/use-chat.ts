'use client';

import {
  CHAT_DOWN_MESSAGE,
  CHAT_WIDGET_KEEP,
  type ApiErrorBody,
  type ChatSource,
} from '@barber/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { readSse } from './sse';

/** Widget state and the streaming request (task 10.6). */

export type ChatMessage = {
  /** Local key; `id` is the server id once known. */
  key: string;
  id?: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: ChatSource[];
  rating?: 1 | -1 | null;
  status: 'streaming' | 'done' | 'error';
  unanswered?: boolean;
};

export const SLOW_DOWN_MESSAGE = "You're sending messages quickly. Wait a minute and try again.";
export const GENERIC_ERROR = 'Something went wrong. Please try again.';
const STORAGE_KEY = 'bb-chat';

type Saved = { owner: string; sessionId?: string; messages: ChatMessage[] };

function load(owner: string): Saved | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    // Logging in or out starts a new conversation.
    return saved.owner === owner ? saved : null;
  } catch {
    return null;
  }
}

function save(state: Saved) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or full storage: the chat still works, it just is not restored.
  }
}

/** Maps a failed response to the message under the bubble. */
export function errorMessageFor(status: number, body: unknown): string {
  if (status === 429) return SLOW_DOWN_MESSAGE;
  const code = (body as ApiErrorBody | null)?.error?.code;
  if (status === 503 || code === 'CHAT_UNAVAILABLE' || code === 'CHAT_DISABLED') {
    return CHAT_DOWN_MESSAGE;
  }
  if (status === 400) return (body as ApiErrorBody | null)?.error?.message ?? GENERIC_ERROR;
  return GENERIC_ERROR;
}

let counter = 0;
const newKey = () => `m${Date.now()}-${(counter += 1)}`;

export function useChat({ owner }: { owner: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const loadedFor = useRef<string | null>(null);

  // Restore this tab's conversation (for this user) once.
  useEffect(() => {
    if (loadedFor.current === owner) return;
    loadedFor.current = owner;
    const saved = load(owner);
    setMessages(saved?.messages ?? []);
    setSessionId(saved?.sessionId);
  }, [owner]);

  useEffect(() => {
    if (loadedFor.current !== owner) return;
    const finished = messages.filter((m) => m.status !== 'streaming').slice(-CHAT_WIDGET_KEEP);
    save({ owner, ...(sessionId ? { sessionId } : {}), messages: finished });
  }, [messages, sessionId, owner]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patchLast = useCallback((patch: (m: ChatMessage) => ChatMessage) => {
    setMessages((list) => {
      const last = list.at(-1);
      if (!last || last.role !== 'assistant') return list;
      return [...list.slice(0, -1), patch(last)];
    });
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || streaming) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setStreaming(true);
      setMessages((list) =>
        [
          ...list,
          { key: newKey(), role: 'user' as const, text: question, status: 'done' as const },
          { key: newKey(), role: 'assistant' as const, text: '', status: 'streaming' as const },
        ].slice(-CHAT_WIDGET_KEEP),
      );
      const fail = (text: string) => patchLast((m) => ({ ...m, text, status: 'error' }));
      try {
        const res = await fetch('/api/v1/chat', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({ question, ...(sessionId ? { sessionId } : {}) }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const body: unknown = await res.json().catch(() => null);
          fail(errorMessageFor(res.status, body));
          return;
        }
        let finished = false;
        await readSse(res.body, ({ event, data }) => {
          const payload = JSON.parse(data) as Record<string, unknown>;
          if (event === 'meta') setSessionId(payload.sessionId as string);
          else if (event === 'token')
            patchLast((m) => ({ ...m, text: m.text + (payload.text as string) }));
          else if (event === 'sources')
            patchLast((m) => ({ ...m, sources: payload as unknown as ChatSource[] }));
          else if (event === 'done') {
            finished = true;
            patchLast((m) => ({
              ...m,
              id: payload.messageId as string,
              unanswered: payload.unanswered as boolean,
              status: 'done',
            }));
          } else if (event === 'error') {
            finished = true;
            fail((payload.message as string | undefined) ?? CHAT_DOWN_MESSAGE);
          }
        });
        if (!finished) fail(GENERIC_ERROR);
      } catch (error) {
        if (controller.signal.aborted) {
          // Stopped by the visitor: keep what arrived, or say it was stopped.
          patchLast((m) =>
            m.text ? { ...m, status: 'done' } : { ...m, text: 'Stopped.', status: 'error' },
          );
        } else {
          fail(error instanceof TypeError ? CHAT_DOWN_MESSAGE : GENERIC_ERROR);
        }
      } finally {
        abortRef.current = null;
        setStreaming(false);
      }
    },
    [patchLast, sessionId, streaming],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Sends the last question again after a failed answer. */
  const retry = useCallback(() => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    setMessages((list) => {
      const i = list.lastIndexOf(lastUser);
      return list.slice(0, i);
    });
    void send(lastUser.text);
  }, [messages, send]);

  const rate = useCallback(
    async (key: string, value: 1 | -1) => {
      const target = messages.find((m) => m.key === key);
      if (!target?.id || !sessionId) return;
      const previous = target.rating ?? null;
      const next = previous === value ? null : value;
      setMessages((list) => list.map((m) => (m.key === key ? { ...m, rating: next } : m)));
      try {
        await api.post(`/api/v1/chat/messages/${encodeURIComponent(target.id)}/rating`, {
          sessionId,
          rating: next,
        });
      } catch {
        setMessages((list) => list.map((m) => (m.key === key ? { ...m, rating: previous } : m)));
        toast.error('Could not save your rating. Please try again.');
      }
    },
    [messages, sessionId],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setSessionId(undefined);
  }, []);

  return { messages, streaming, send, stop, retry, rate, reset };
}
