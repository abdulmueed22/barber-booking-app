'use client';

import { BookOpen, MessagesSquare } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { ChatLogsPanel } from './chat-logs-panel';
import { KbPanel } from './kb-panel';

const TABS = [
  { id: 'kb', label: 'Knowledge base', icon: BookOpen },
  { id: 'logs', label: 'Chat logs', icon: MessagesSquare },
] as const;

/** `/admin/chatbot` tabs in the URL (`?tab=kb|logs`), so Back and shared links work (tasks 10.4, 10.8). */
export function ChatbotTabs() {
  const params = useSearchParams();
  const tab = params.get('tab') === 'logs' ? 'logs' : 'kb';
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Chatbot sections" className="flex gap-1 border-b border-border">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <Link
              key={id}
              href={`/admin/chatbot?tab=${id}`}
              scroll={false}
              aria-current={active ? 'page' : undefined}
              className={cn(
                '-mb-px flex min-h-11 cursor-pointer items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                active
                  ? 'border-brand text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      {tab === 'logs' ? (
        <ChatLogsPanel />
      ) : (
        <KbPanel key={params.get('upload') ?? 'kb'} openUpload={params.get('upload') === '1'} />
      )}
    </div>
  );
}
