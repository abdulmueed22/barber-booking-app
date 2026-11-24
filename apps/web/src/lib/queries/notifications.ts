'use client';

import type { Notification, NotificationList, ReadAllResponse } from '@barber/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** The bell shows the newest 10 (spec 8.3). */
export const BELL_LIMIT = 10;
export const notificationKeys = {
  all: ['notifications'] as const,
  bell: ['notifications', 'bell'] as const,
};

/** Polls every 60 s while the tab is visible, and on window focus. Pass `enabled: false` for guests. */
export function useNotifications({ enabled }: { enabled: boolean }) {
  return useQuery({
    queryKey: notificationKeys.bell,
    queryFn: () => api.get<NotificationList>(`/api/v1/notifications?limit=${BELL_LIMIT}`),
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

type Snapshot = { previous: NotificationList | undefined };

/** Applies `change` to the cached bell list and returns the old value for rollback. */
async function patchBell(
  queryClient: QueryClient,
  change: (list: NotificationList) => NotificationList,
): Promise<Snapshot> {
  await queryClient.cancelQueries({ queryKey: notificationKeys.bell });
  const previous = queryClient.getQueryData<NotificationList>(notificationKeys.bell);
  if (previous) queryClient.setQueryData(notificationKeys.bell, change(previous));
  return { previous };
}

function rollback(queryClient: QueryClient, context: Snapshot | undefined) {
  if (context?.previous) queryClient.setQueryData(notificationKeys.bell, context.previous);
}

/** Optimistic: the item turns read and the count drops at once; rolled back on error. */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation<Notification, Error, string, Snapshot>({
    mutationFn: (id) => api.patch<Notification>(`/api/v1/notifications/${id}/read`),
    onMutate: (id) =>
      patchBell(queryClient, (list) => {
        const target = list.data.find((n) => n.id === id);
        if (!target || target.readAt) return list;
        const readAt = new Date().toISOString();
        return {
          data: list.data.map((n) => (n.id === id ? { ...n, readAt } : n)),
          meta: { ...list.meta, unreadCount: Math.max(0, list.meta.unreadCount - 1) },
        };
      }),
    onError: (_error, _id, context) => rollback(queryClient, context),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.bell }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation<ReadAllResponse, Error, void, Snapshot>({
    mutationFn: () => api.post<ReadAllResponse>('/api/v1/notifications/read-all'),
    onMutate: () =>
      patchBell(queryClient, (list) => {
        const readAt = new Date().toISOString();
        return {
          data: list.data.map((n) => (n.readAt ? n : { ...n, readAt })),
          meta: { ...list.meta, unreadCount: 0 },
        };
      }),
    onError: (_error, _vars, context) => rollback(queryClient, context),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.bell }),
  });
}
