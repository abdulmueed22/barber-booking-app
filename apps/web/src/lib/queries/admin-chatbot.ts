'use client';

import type {
  AdminChatLogDetail,
  AdminChatLogList,
  AdminChatStats,
  AdminChatbotOverview,
  ChatLogFilter,
  AdminKbDocument,
  AdminKbList,
  KbDocumentStatus,
} from '@barber/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { adminKeys, toQuery } from './admin';

/** `/admin/chatbot` (tasks 10.4, 10.8). Keys start with 'admin', so logout's `clear()` drops them. */
export const chatbotKeys = {
  all: [...adminKeys.all, 'chatbot'] as const,
  kb: [...adminKeys.all, 'chatbot', 'kb'] as const,
  stats: [...adminKeys.all, 'chatbot', 'stats'] as const,
  logs: [...adminKeys.all, 'chatbot', 'logs'] as const,
};

/** While a document is being indexed the list refreshes every 3 s, then stops. */
export const KB_POLL_MS = 3000;

export type KbListParams = { status?: KbDocumentStatus | undefined; page: number };

export function useKbDocuments(params: KbListParams) {
  return useQuery({
    queryKey: [...chatbotKeys.kb, params],
    queryFn: () =>
      api.get<AdminKbList>(
        `/api/v1/admin/chatbot/kb${toQuery({ status: params.status, page: params.page })}`,
      ),
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      query.state.data?.data.some((d) => d.status === 'processing') ? KB_POLL_MS : false,
  });
}

export function useChatbotOverview() {
  return useQuery({
    queryKey: chatbotKeys.stats,
    queryFn: () => api.get<AdminChatbotOverview>('/api/v1/admin/chatbot/stats'),
  });
}

function useInvalidateChatbot() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: chatbotKeys.all });
}

export function useUploadKb() {
  const invalidate = useInvalidateChatbot();
  return useMutation({
    mutationFn: ({
      file,
      title,
      showInHelp,
    }: {
      file: File;
      title: string;
      showInHelp: boolean;
    }) => {
      const form = new FormData();
      form.append('file', file);
      if (title.trim()) form.append('title', title.trim());
      form.append('showInHelp', String(showInHelp));
      return api.postForm<AdminKbDocument>('/api/v1/admin/chatbot/kb', form);
    },
    onSettled: invalidate,
  });
}

export function useReindexKb() {
  const invalidate = useInvalidateChatbot();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<AdminKbDocument>(`/api/v1/admin/chatbot/kb/${encodeURIComponent(id)}/reindex`),
    onSettled: invalidate,
  });
}

export function useUpdateKb() {
  const invalidate = useInvalidateChatbot();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; title?: string; showInHelp?: boolean }) =>
      api.patch<AdminKbDocument>(`/api/v1/admin/chatbot/kb/${encodeURIComponent(id)}`, body),
    onSettled: invalidate,
  });
}

export function useDeleteKb() {
  const invalidate = useInvalidateChatbot();
  return useMutation({
    mutationFn: (id: string) =>
      api.delete<void>(`/api/v1/admin/chatbot/kb/${encodeURIComponent(id)}`),
    onSettled: invalidate,
  });
}

export function useReindexShops() {
  const invalidate = useInvalidateChatbot();
  return useMutation({
    mutationFn: () => api.post<{ queued: number }>('/api/v1/admin/chatbot/reindex-shops'),
    onSettled: invalidate,
  });
}

// ---- 10.8 chat logs ----

export type ChatLogParams = {
  filter: ChatLogFilter;
  q?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  page: number;
};

export function useChatLogs(params: ChatLogParams) {
  return useQuery({
    queryKey: [...chatbotKeys.logs, params],
    queryFn: () => api.get<AdminChatLogList>(`/api/v1/admin/chatbot/logs${toQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useChatLog(id: string | null) {
  return useQuery({
    queryKey: [...chatbotKeys.logs, 'detail', id],
    queryFn: () =>
      api.get<AdminChatLogDetail>(`/api/v1/admin/chatbot/logs/${encodeURIComponent(id!)}`),
    enabled: id !== null,
  });
}

export function useChatStats(days: 7 | 30) {
  return useQuery({
    queryKey: [...chatbotKeys.stats, days],
    queryFn: () => api.get<AdminChatStats>(`/api/v1/admin/chatbot/stats?days=${days}`),
  });
}
