'use client';

import type { ChatStatus } from '@barber/shared';
import { useQuery } from '@tanstack/react-query';
import { Bot, RotateCcw, TriangleAlert, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { api } from '@/lib/api';
import { useMe } from '@/lib/queries/auth';
import { useMediaQuery } from '@/lib/use-media-query';
import { ChatInput } from './chat-input';
import { ChatBubble } from './chat-message';
import { useChat } from './use-chat';

export const SUGGESTIONS = [
  'How do I cancel a booking?',
  'Which shops are open on Sunday?',
  'How do I list my shop?',
];

export const chatStatusKey = ['chat', 'status'] as const;

/**
 * The chat conversation (task 10.6). From 640 px a card above the launcher (non-modal dialog, Esc closes); on phones
 * a full-screen sheet that traps focus. Loaded only when the launcher is first opened.
 */
export function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const desktop = useMediaQuery('(min-width: 640px)');
  const me = useMe();
  const chat = useChat({ owner: me.data?.id ?? 'guest' });
  const status = useQuery({
    queryKey: chatStatusKey,
    queryFn: () => api.get<ChatStatus>('/api/v1/chat/status'),
    enabled: open,
    staleTime: 30_000,
  });
  const down = status.data ? !status.data.enabled || !status.data.available : false;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const last = chat.messages.at(-1);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, desktop]);

  // Keep the newest text in view while it streams.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages]);

  // Errors announce themselves (their bubble is role="alert"), so they are not repeated here.
  const announce =
    last?.role === 'assistant' && last.status !== 'error'
      ? last.status === 'streaming'
        ? 'Assistant is answering'
        : 'Answer ready'
      : '';

  const body: ReactNode = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 flex-col">
          <h2 className="font-heading text-lg font-semibold">Ask the assistant</h2>
          <p className="text-xs text-muted-foreground">
            Answers from our help centre and shop listings
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 cursor-pointer"
            aria-label="New chat"
            onClick={chat.reset}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 cursor-pointer"
            aria-label="Close chat assistant"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>

      {down ? (
        <div
          role="alert"
          className="flex flex-col gap-2 border-b border-border bg-muted px-4 py-3 text-sm"
        >
          <p className="flex items-start gap-2">
            <TriangleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-warning-text"
            />
            The chatbot is down right now. You can still browse the{' '}
            <Link
              href="/help"
              className="text-brand underline underline-offset-2"
              onClick={onClose}
            >
              Help centre
            </Link>
            .
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 w-fit cursor-pointer"
            disabled={status.isFetching}
            onClick={() => void status.refetch()}
          >
            Check again
          </Button>
        </div>
      ) : null}

      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {chat.messages.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="flex items-center gap-2 text-muted-foreground">
              <Bot aria-hidden="true" className="size-5 text-brand" />
              Hi! Ask me about booking, cancelling, reviews or a shop.
            </p>
            <div className="flex flex-col items-start gap-2">
              {SUGGESTIONS.map((s) => (
                <Button
                  key={s}
                  type="button"
                  variant="outline"
                  className="h-auto min-h-11 cursor-pointer rounded-full text-left whitespace-normal"
                  disabled={down || chat.streaming}
                  onClick={() => void chat.send(s)}
                >
                  {s}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          chat.messages.map((m, i) => (
            <ChatBubble
              key={m.key}
              message={m}
              canRetry={i === chat.messages.length - 1 && !chat.streaming}
              onRetry={chat.retry}
              onRate={(value) => void chat.rate(m.key, value)}
            />
          ))
        )}
      </div>
      <p role="status" aria-atomic="true" className="sr-only">
        {announce}
      </p>

      <ChatInput
        ref={inputRef}
        disabled={down}
        streaming={chat.streaming}
        onSend={(text) => void chat.send(text)}
        onStop={chat.stop}
      />
    </div>
  );

  if (!desktop) {
    return (
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        <SheetContent
          side="bottom"
          className="h-dvh gap-0 p-0 [&>button.absolute]:hidden"
          aria-describedby={undefined}
        >
          <SheetTitle className="sr-only">Chat assistant</SheetTitle>
          <SheetDescription className="sr-only">
            Answers from our help centre and shop listings
          </SheetDescription>
          {body}
        </SheetContent>
      </Sheet>
    );
  }

  if (!open) return null;
  return (
    <div
      id="chat-panel"
      role="dialog"
      aria-label="Chat assistant"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      // Height leaves at least 3 rem above the panel; the sticky "Book now" bar only exists below lg.
      className="fixed right-4 bottom-24 z-50 flex h-[min(560px,calc(100dvh_-_9rem))] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-md [body[data-sticky-bar]_&]:bottom-44 [body[data-sticky-bar]_&]:h-[min(560px,calc(100dvh_-_14rem))] lg:[body[data-sticky-bar]_&]:bottom-24 lg:[body[data-sticky-bar]_&]:h-[min(560px,calc(100dvh_-_9rem))]"
    >
      {body}
    </div>
  );
}
