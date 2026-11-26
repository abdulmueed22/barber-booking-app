'use client';

import { CHAT_QUESTION_MAX } from '@barber/shared';
import { SendHorizontal, Square } from 'lucide-react';
import { forwardRef, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const MAX_LINES_PX = 4 * 24 + 16;

/**
 * Question box (task 10.6). Enter sends, Shift+Enter adds a line, and Enter while an IME is composing (Urdu,
 * Chinese…) never sends. Grows to four lines. A Stop button replaces Send while an answer streams.
 */
export const ChatInput = forwardRef<
  HTMLTextAreaElement,
  {
    disabled: boolean;
    streaming: boolean;
    onSend: (text: string) => void;
    onStop: () => void;
  }
>(function ChatInput({ disabled, streaming, onSend, onStop }, ref) {
  const id = useId();
  const [text, setText] = useState('');
  const local = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = local.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_LINES_PX)}px`;
  }, [text]);

  const submit = () => {
    if (disabled || streaming || !text.trim()) return;
    onSend(text);
    setText('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.nativeEvent.isComposing || e.keyCode === 229 || e.repeat) return;
    submit();
  };

  return (
    <form
      className="flex flex-col gap-1 border-t border-border bg-card p-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-end gap-2">
        <label htmlFor={`${id}-q`} className="sr-only">
          Your question
        </label>
        <textarea
          id={`${id}-q`}
          ref={(el) => {
            local.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          rows={1}
          value={text}
          maxLength={CHAT_QUESTION_MAX}
          disabled={disabled}
          placeholder="Ask about booking or a shop…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          aria-describedby={`${id}-count`}
          className={cn(
            'min-h-11 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2.5 text-base leading-6 outline-none',
            'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60',
          )}
        />
        {streaming ? (
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="size-11 shrink-0 cursor-pointer"
            aria-label="Stop answering"
            onClick={onStop}
          >
            <Square aria-hidden="true" className="fill-current" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            className="size-11 shrink-0 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
            aria-label="Send"
            disabled={disabled || !text.trim()}
          >
            <SendHorizontal aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="flex justify-between gap-2 text-xs text-muted-foreground">
        <span>AI answers can be wrong. Check details on the shop page.</span>
        <span id={`${id}-count`} className="shrink-0 tabular-nums">
          {text.length}/{CHAT_QUESTION_MAX}
        </span>
      </div>
    </form>
  );
});
