'use client';

import type { Notification } from '@barber/shared';
import { formatDistanceToNowStrict } from 'date-fns';
import { Bell, BellOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/lib/queries/auth';
import {
  useMarkAllRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/lib/queries/notifications';
import { cn } from '@/lib/utils';

const badgeText = (n: number) => (n > 9 ? '9+' : String(n));

/** "5 min ago"; the full time goes in the `title`. */
function relativeTime(iso: string): string {
  return `${formatDistanceToNowStrict(new Date(iso))} ago`;
}

function NotificationItem({
  item,
  onOpen,
}: {
  item: Notification;
  onOpen: (item: Notification) => void;
}) {
  const unread = item.readAt === null;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className={cn(
            'mt-2 size-2 shrink-0 rounded-full',
            unread ? 'bg-brand' : 'bg-transparent',
          )}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {unread && <span className="sr-only">Unread: </span>}
          <span className={cn('text-sm', unread ? 'font-medium' : 'font-normal')}>
            {item.title}
          </span>
          {item.body && (
            <span className="line-clamp-2 text-sm text-muted-foreground">{item.body}</span>
          )}
          <time
            dateTime={item.createdAt}
            title={new Date(item.createdAt).toLocaleString()}
            className="text-xs text-muted-foreground"
          >
            {relativeTime(item.createdAt)}
          </time>
        </span>
      </button>
    </li>
  );
}

/**
 * Navbar bell (task 8.3): unread badge, popover with the newest 10, mark read on click, mark all.
 * Polls every 60 s while the tab is visible. Rendered only for a logged-in user, so guests never poll.
 */
export function NotificationBell({ triggerClassName }: { triggerClassName?: string }) {
  const { data: user } = useMe();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const query = useNotifications({ enabled: !!user });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllRead();

  const unread = query.data?.meta.unreadCount ?? 0;

  // Announce only when the count goes up, with context (never a bare number).
  const previous = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    if (query.data === undefined) return;
    if (previous.current !== null && unread > previous.current) {
      setAnnouncement(`${unread} unread notifications`);
    }
    previous.current = unread;
  }, [unread, query.data]);

  const { refetch } = query;
  useEffect(() => {
    if (open && user) void refetch();
  }, [open, user, refetch]);

  if (!user) return null;

  const onOpenItem = (item: Notification) => {
    if (item.readAt === null) {
      markRead.mutate(item.id, {
        onError: () => toast.error('Could not mark the notification as read.'),
      });
    }
    setOpen(false);
    if (item.link) router.push(item.link);
  };

  const onMarkAll = () => {
    markAll.mutate(undefined, {
      onError: () => toast.error('Could not mark notifications as read.'),
    });
  };

  const items = query.data?.data ?? [];

  return (
    <>
      <span role="status" aria-atomic="true" className="sr-only">
        {announcement}
      </span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            className={cn('relative size-11 shrink-0 cursor-pointer', triggerClassName)}
          >
            <Bell aria-hidden="true" className="size-5" />
            {unread > 0 && (
              <span
                aria-hidden="true"
                data-testid="notification-badge"
                className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[0.6875rem] leading-none font-semibold text-brand-foreground tabular-nums"
              >
                {badgeText(unread)}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[calc(100vw-2rem)] max-w-sm p-0">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="font-heading text-base font-semibold">Notifications</h2>
            <Button
              type="button"
              variant="link"
              size="sm"
              onClick={onMarkAll}
              disabled={unread === 0 || markAll.isPending}
              className="h-auto min-h-11 cursor-pointer px-1 text-brand"
            >
              Mark all as read
            </Button>
          </div>
          <div className="max-h-[min(70vh,28rem)] overflow-y-auto p-2">
            {query.isPending ? (
              <div
                role="status"
                aria-label="Loading notifications"
                className="flex flex-col gap-2 p-1"
              >
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14 w-full rounded-lg" />
                ))}
              </div>
            ) : query.isError && items.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                <p className="text-sm text-muted-foreground">Couldn&apos;t load notifications</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
                  Retry
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <BellOff aria-hidden="true" className="size-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">You&apos;re all caught up</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {items.map((item) => (
                  <NotificationItem key={item.id} item={item} onOpen={onOpenItem} />
                ))}
              </ul>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
