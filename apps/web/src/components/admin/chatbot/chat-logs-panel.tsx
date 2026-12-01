'use client';

import { CHAT_LOG_FILTERS, type AdminChatLogItem, type ChatLogFilter } from '@barber/shared';
import {
  CircleCheck,
  CircleHelp,
  Clock,
  FileText,
  MessagesSquare,
  Store,
  ThumbsDown,
  ThumbsUp,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { adminDateTime, pageParam } from '@/lib/admin-format';
import { useChatLog, useChatLogs, useChatStats } from '@/lib/queries/admin-chatbot';
import { cn } from '@/lib/utils';
import { DataTable, type DataColumn } from '../data-table';
import { DataTablePagination } from '../data-table-pagination';
import { SearchInput } from '../search-input';
import { useUrlState } from '../use-url-state';

const FILTER_LABEL: Record<ChatLogFilter, string> = {
  all: 'All',
  unanswered: 'Unanswered',
  down: 'Thumbs down',
  up: 'Thumbs up',
  unrated: 'Unrated',
};
const FILTER_ORDER: ChatLogFilter[] = ['all', 'unanswered', 'down', 'up', 'unrated'];
const EMPTY: Record<ChatLogFilter, string> = {
  all: 'No chats in this period',
  unanswered: 'No unanswered questions in this period',
  down: 'No thumbs down in this period',
  up: 'No thumbs up in this period',
  unrated: 'No unrated answers in this period',
};

const seconds = (ms: number | null) => (ms === null ? '—' : `${(ms / 1000).toFixed(1)} s`);

function StatusBadge({ unanswered }: { unanswered: boolean }) {
  const Icon = unanswered ? CircleHelp : CircleCheck;
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        unanswered ? 'bg-warning text-warning-foreground' : 'bg-success text-success-foreground',
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {unanswered ? 'Unanswered' : 'Answered'}
    </span>
  );
}

function Rating({ value }: { value: 1 | -1 | null }) {
  if (value === null) return <span className="text-muted-foreground">Not rated</span>;
  const Icon = value === 1 ? ThumbsUp : ThumbsDown;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon aria-hidden="true" className="size-4" />
      {value === 1 ? 'Helpful' : 'Not helpful'}
    </span>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: string | undefined;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-4 shadow-sm">
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
        {label}
      </span>
      {value === undefined ? (
        <Skeleton className="h-8 w-16" />
      ) : (
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
      )}
    </div>
  );
}

function LogDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const log = useChatLog(id);
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Chat answer</SheetTitle>
          <SheetDescription>
            {log.data ? adminDateTime(log.data.createdAt) : 'Loading…'}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-4 pb-6">
          {log.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : log.isError ? (
            <p className="text-destructive-text">This chat could not be loaded.</p>
          ) : (
            <>
              <section className="flex flex-col gap-1">
                <h3 className="text-sm font-medium text-muted-foreground">Question</h3>
                <p className="rounded-lg bg-primary px-3 py-2 whitespace-pre-wrap text-primary-foreground">
                  {log.data.question}
                </p>
                <p className="text-xs text-muted-foreground">
                  {log.data.user ? `${log.data.user.name} (${log.data.user.role})` : 'Guest'}
                </p>
              </section>
              <section className="flex flex-col gap-1">
                <h3 className="text-sm font-medium text-muted-foreground">Answer</h3>
                <p className="rounded-lg bg-muted px-3 py-2 whitespace-pre-wrap">
                  {log.data.answer}
                </p>
                <div className="flex flex-wrap gap-3 text-sm">
                  <StatusBadge unanswered={log.data.isUnanswered} />
                  <Rating value={log.data.rating} />
                  <span className="text-muted-foreground tabular-nums">
                    Score {log.data.topScore?.toFixed(2) ?? '—'} · {seconds(log.data.latencyMs)} ·{' '}
                    {log.data.model ?? 'no model'}
                  </span>
                </div>
              </section>
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium text-muted-foreground">Sources searched</h3>
                {log.data.sources.length === 0 ? (
                  <p className="text-sm text-muted-foreground">None</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {log.data.sources.map((s) => {
                      const Icon = s.type === 'shop' ? Store : FileText;
                      return (
                        <li key={s.chunkId} className="flex items-center gap-2 text-sm">
                          <Icon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-muted-foreground"
                          />
                          {s.url && !s.deleted ? (
                            <Link href={s.url} className="text-brand underline underline-offset-2">
                              {s.title}
                            </Link>
                          ) : (
                            <span className={cn(s.deleted && 'text-muted-foreground italic')}>
                              {s.title}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
              {log.data.isUnanswered ? (
                <Button asChild className="h-11 w-fit cursor-pointer">
                  <Link href="/admin/chatbot?tab=kb&upload=1">
                    <Upload aria-hidden="true" />
                    Update knowledge base
                  </Link>
                </Button>
              ) : null}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** The "Chat logs" tab of `/admin/chatbot` (task 10.8). */
export function ChatLogsPanel() {
  const id = useId();
  const url = useUrlState();
  const filterParam = url.get('filter');
  const filter = (CHAT_LOG_FILTERS as readonly string[]).includes(filterParam ?? '')
    ? (filterParam as ChatLogFilter)
    : 'all';
  const days = url.get('days') === '30' ? 30 : 7;
  const page = pageParam(url.params.get('page'));
  const from = url.get('from');
  const to = url.get('to');
  const q = url.get('q');
  const logs = useChatLogs({ filter, q, from, to, page });
  const stats = useChatStats(days);
  const [openId, setOpenId] = useState<string | null>(null);
  const s = stats.data;

  const columns: DataColumn<AdminChatLogItem>[] = [
    {
      key: 'question',
      header: 'Question',
      hideLabelOnMobile: true,
      cell: (l) => (
        <button
          type="button"
          onClick={() => setOpenId(l.id)}
          className="line-clamp-2 cursor-pointer rounded-sm text-left font-medium hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {l.question || '(no question)'}
        </button>
      ),
    },
    {
      key: 'time',
      header: 'Time',
      className: 'tabular-nums whitespace-nowrap',
      cell: (l) => adminDateTime(l.createdAt),
    },
    { key: 'status', header: 'Status', cell: (l) => <StatusBadge unanswered={l.isUnanswered} /> },
    { key: 'rating', header: 'Rating', cell: (l) => <Rating value={l.rating} /> },
    {
      key: 'score',
      header: 'Score',
      className: 'tabular-nums',
      cell: (l) => l.topScore?.toFixed(2) ?? '—',
    },
    {
      key: 'latency',
      header: 'Latency',
      className: 'tabular-nums whitespace-nowrap',
      cell: (l) => seconds(l.latencyMs),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Last {days} days</h2>
        <div role="group" aria-label="Period" className="flex gap-1">
          {([7, 30] as const).map((d) => (
            <Button
              key={d}
              type="button"
              variant={days === d ? 'secondary' : 'outline'}
              className="h-11 cursor-pointer"
              aria-pressed={days === d}
              onClick={() => url.set({ days: d === 7 ? null : d })}
            >
              {d} days
            </Button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile icon={MessagesSquare} label="Questions" value={s ? String(s.questions) : undefined} />
        <Tile
          icon={CircleHelp}
          label="Unanswered"
          value={s ? `${Math.round(s.unansweredRate * 100)}%` : undefined}
        />
        <Tile icon={ThumbsUp} label="Thumbs up" value={s ? String(s.thumbsUp) : undefined} />
        <Tile icon={ThumbsDown} label="Thumbs down" value={s ? String(s.thumbsDown) : undefined} />
        <Tile
          icon={Clock}
          label="Median answer time"
          value={s ? seconds(s.medianLatencyMs) : undefined}
        />
      </div>

      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {FILTER_ORDER.map((f) => (
          <Button
            key={f}
            type="button"
            variant={filter === f ? 'default' : 'outline'}
            className="h-11 cursor-pointer rounded-full"
            aria-pressed={filter === f}
            onClick={() => url.set({ filter: f === 'all' ? null : f })}
          >
            {FILTER_LABEL[f]}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <SearchInput
          label="Search questions"
          placeholder="Words in the question"
          value={q ?? ''}
          onChange={(value) => url.set({ q: value })}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-from`}>From</Label>
          <Input
            id={`${id}-from`}
            type="date"
            className="h-11"
            value={from ?? ''}
            onChange={(e) => url.set({ from: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-to`}>To</Label>
          <Input
            id={`${id}-to`}
            type="date"
            className="h-11"
            value={to ?? ''}
            onChange={(e) => url.set({ to: e.target.value })}
          />
        </div>
      </div>

      <DataTable
        label="Chat logs"
        columns={columns}
        rows={logs.data?.data}
        rowKey={(l) => l.id}
        isLoading={logs.isPending}
        error={logs.error}
        onRetry={() => void logs.refetch()}
        empty={{ icon: MessagesSquare, title: EMPTY[filter] }}
      />
      {logs.data ? (
        <DataTablePagination
          page={page}
          limit={logs.data.meta.limit}
          total={logs.data.meta.total}
          onPageChange={(p) => url.set({ page: p })}
        />
      ) : null}
      {openId ? <LogDetail id={openId} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}
