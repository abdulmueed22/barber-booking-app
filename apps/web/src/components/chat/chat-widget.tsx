'use client';

import { MessageCircle, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { ChatErrorBoundary } from './chat-error-boundary';

/** Loaded on first open, so the widget adds almost nothing to the first page load (NFR-08). */
const ChatPanel = dynamic(() => import('./chat-panel').then((m) => m.ChatPanel), { ssr: false });

/** Other parts of the site (the /help page) open the chat with this event. */
export const OPEN_CHAT_EVENT = 'bb-chat:open';

/** Areas of one role that have their own tools; the chat is for public and customer pages (FR-BOT-01). */
export function chatHiddenOn(pathname: string): boolean {
  return /^\/(barber|admin)(\/|$)/.test(pathname);
}

function ChatLauncher() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const onOpen = () => {
      setLoaded(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, []);

  // Focus goes back to the launcher when the panel closes.
  useEffect(() => {
    if (wasOpen.current && !open) launcherRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        aria-label={open ? 'Close chat assistant' : 'Open chat assistant'}
        aria-expanded={open}
        aria-controls="chat-panel"
        onClick={() => {
          setLoaded(true);
          setOpen((o) => !o);
        }}
        className={cn(
          'fixed right-4 bottom-4 z-40 flex size-14 cursor-pointer items-center justify-center rounded-full bg-brand text-brand-foreground shadow-md transition-[opacity,transform] duration-200 hover:opacity-90 motion-safe:hover:scale-105',
          'focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:outline-none',
          // Above a page's fixed bottom bar ("Book now") on phones.
          '[body[data-sticky-bar]_&]:bottom-24 lg:[body[data-sticky-bar]_&]:bottom-4',
        )}
      >
        {open ? (
          <X aria-hidden="true" className="size-6" />
        ) : (
          <MessageCircle aria-hidden="true" className="size-6" />
        )}
      </button>
      {loaded ? <ChatPanel open={open} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Mounted once in the root layout; renders nothing on /barber and /admin (task 10.6). */
export function ChatWidget() {
  const pathname = usePathname();
  if (chatHiddenOn(pathname)) return null;
  return (
    <ChatErrorBoundary>
      <ChatLauncher />
    </ChatErrorBoundary>
  );
}

/** Marks the page as having a fixed bottom bar while `active`, so the launcher moves above it. */
export function useStickyBarMarker(active = true) {
  useEffect(() => {
    if (!active) return;
    document.body.dataset.stickyBar = '';
    return () => {
      delete document.body.dataset.stickyBar;
    };
  }, [active]);
}
