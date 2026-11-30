'use client';

import type { ChatSource } from '@barber/shared';
import { FileText, RotateCcw, Store, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ChatMessage } from './use-chat';

function Citation({ n, sources }: { n: number; sources: ChatSource[] }) {
  const source = sources.find((s) => s.n === n);
  // A number with no matching source (a model slip) is dropped rather than shown as a dead marker.
  if (!source) return null;
  if (!source.url) return <sup>{n}</sup>;
  return (
    <sup>
      <Link
        href={source.url}
        className="rounded-sm px-0.5 font-semibold text-brand underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        aria-label={`Source ${n}: ${source.title}`}
      >
        {n}
      </Link>
    </sup>
  );
}

/** Turns "[1]" (and a grouped "[1, 2]") into small superscript links to the matching sources. */
export function withCitations(text: string, sources: ChatSource[] = []): ReactNode[] {
  return text.split(/(\[\d+(?:\s*,\s*\d+)*\])/g).map((part, i) => {
    const m = /^\[([\d,\s]+)\]$/.exec(part);
    if (!m) return <Fragment key={i}>{part}</Fragment>;
    return (
      <Fragment key={i}>
        {m[1]!.split(',').map((n) => (
          <Citation key={n} n={Number(n)} sources={sources} />
        ))}
      </Fragment>
    );
  });
}

function Sources({ sources }: { sources: ChatSource[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">Sources</span>
      <ul className="flex flex-wrap gap-1.5">
        {sources.map((s) => {
          const Icon = s.type === 'shop' ? Store : FileText;
          const body = (
            <>
              <Icon aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">
                {s.n}. {s.title}
              </span>
            </>
          );
          const chip =
            'inline-flex max-w-full min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs';
          return (
            <li key={`${s.n}-${s.title}`} className="max-w-full">
              {s.url ? (
                <Link
                  href={s.url}
                  className={cn(
                    chip,
                    'cursor-pointer transition-colors duration-150 hover:border-brand hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  )}
                >
                  {body}
                </Link>
              ) : (
                <span className={chip}>{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ChatBubble({
  message,
  onRate,
  onRetry,
  canRetry,
}: {
  message: ChatMessage;
  onRate: (value: 1 | -1) => void;
  onRetry: () => void;
  canRetry: boolean;
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-xl rounded-br-sm bg-primary px-3.5 py-2 break-words whitespace-pre-wrap text-primary-foreground">
          {message.text}
        </p>
      </div>
    );
  }

  if (message.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-2">
        <p
          role="alert"
          className="max-w-[85%] rounded-xl rounded-bl-sm border border-destructive/40 bg-muted px-3.5 py-2 text-foreground"
        >
          {message.text}
        </p>
        {canRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-11 cursor-pointer"
            onClick={onRetry}
          >
            <RotateCcw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  const thinking = message.status === 'streaming' && !message.text;
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="max-w-[90%] rounded-xl rounded-bl-sm bg-muted px-3.5 py-2 break-words whitespace-pre-wrap text-foreground">
        {thinking ? (
          <span className="inline-flex items-center gap-1" aria-label="Thinking">
            <span className="flex gap-1 motion-reduce:hidden" aria-hidden="true">
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground" />
            </span>
            <span className="hidden motion-reduce:inline">Thinking…</span>
          </span>
        ) : (
          withCitations(message.text, message.sources)
        )}
      </div>
      {message.sources?.length ? <Sources sources={message.sources} /> : null}
      {message.status === 'done' && message.id ? (
        <div className="flex gap-1" role="group" aria-label="Rate this answer">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn('size-11 cursor-pointer', message.rating === 1 && 'text-brand')}
            aria-label="Helpful"
            aria-pressed={message.rating === 1}
            onClick={() => onRate(1)}
          >
            <ThumbsUp aria-hidden="true" className={cn(message.rating === 1 && 'fill-current')} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn('size-11 cursor-pointer', message.rating === -1 && 'text-brand')}
            aria-label="Not helpful"
            aria-pressed={message.rating === -1}
            onClick={() => onRate(-1)}
          >
            <ThumbsDown
              aria-hidden="true"
              className={cn(message.rating === -1 && 'fill-current')}
            />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
