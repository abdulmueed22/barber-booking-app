'use client';

import type {
  AdminShopCounts,
  AdminShopDetail,
  AdminShopList,
  AdminUserDetail,
  AdminUserList,
  ShopStatus,
  UserRole,
} from '@barber/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Query keys of the admin area. Everything starts with 'admin', so logout's `clear()` drops it all. */
export const adminKeys = {
  all: ['admin'] as const,
  shops: ['admin', 'shops'] as const,
  users: ['admin', 'users'] as const,
  reviews: ['admin', 'reviews'] as const,
  photos: ['admin', 'photos'] as const,
  stats: ['admin', 'stats'] as const,
  bookings: ['admin', 'bookings'] as const,
  categories: ['admin', 'categories'] as const,
  cities: ['admin', 'cities'] as const,
  logs: ['admin', 'logs'] as const,
};

/** Builds `?a=1&b=2`, leaving out empty values. */
export function toQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

// ---- 9.2 shops ----

export type ShopListParams = { status: ShopStatus; q?: string | undefined; page: number };

export function useAdminShops(params: ShopListParams) {
  return useQuery({
    queryKey: [...adminKeys.shops, 'list', params],
    queryFn: () =>
      api.get<AdminShopList>(
        `/api/v1/admin/shops${toQuery({ status: params.status, q: params.q, page: params.page })}`,
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAdminShop(id: string) {
  return useQuery({
    queryKey: [...adminKeys.shops, 'detail', id],
    queryFn: () => api.get<AdminShopDetail>(`/api/v1/admin/shops/${encodeURIComponent(id)}`),
  });
}

export type ShopActionName = 'approve' | 'reject' | 'suspend' | 'reactivate';

/** Approve, reject, suspend or reactivate. Refreshes every shop list, the counts and the detail. */
export function useShopAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ action, reason }: { action: ShopActionName; reason?: string | undefined }) =>
      api.post<AdminShopDetail>(
        `/api/v1/admin/shops/${encodeURIComponent(id)}/${action}`,
        reason === undefined ? {} : { reason },
      ),
    onSuccess: (shop) => {
      queryClient.setQueryData([...adminKeys.shops, 'detail', id], shop);
      void queryClient.invalidateQueries({ queryKey: adminKeys.shops });
      void queryClient.invalidateQueries({ queryKey: adminKeys.stats });
      void queryClient.invalidateQueries({ queryKey: adminKeys.logs });
    },
    onError: () => {
      // A 409 means the page is stale (another admin acted): show the current state.
      void queryClient.invalidateQueries({ queryKey: adminKeys.shops });
    },
  });
}

// ---- 9.3 users ----

export type UserListParams = {
  q?: string | undefined;
  role?: UserRole | undefined;
  status?: 'active' | 'inactive' | undefined;
  page: number;
};

export function useAdminUsers(params: UserListParams) {
  return useQuery({
    queryKey: [...adminKeys.users, 'list', params],
    queryFn: () => api.get<AdminUserList>(`/api/v1/admin/users${toQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useAdminUser(id: string) {
  return useQuery({
    queryKey: [...adminKeys.users, 'detail', id],
    queryFn: () => api.get<AdminUserDetail>(`/api/v1/admin/users/${encodeURIComponent(id)}`),
  });
}

export function useSetUserStatus(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { isActive: boolean; reason?: string | undefined }) =>
      api.patch<AdminUserDetail>(`/api/v1/admin/users/${encodeURIComponent(id)}`, body),
    onSuccess: (user) => {
      queryClient.setQueryData([...adminKeys.users, 'detail', id], user);
      void queryClient.invalidateQueries({ queryKey: adminKeys.users });
      void queryClient.invalidateQueries({ queryKey: adminKeys.shops });
      void queryClient.invalidateQueries({ queryKey: adminKeys.stats });
      void queryClient.invalidateQueries({ queryKey: adminKeys.logs });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: adminKeys.users }),
  });
}

/** Shop counts per status for the sidebar badge and the shop tabs (one tiny list request). */
export function useAdminShopCounts() {
  return useQuery({
    queryKey: [...adminKeys.shops, 'counts'],
    queryFn: async (): Promise<AdminShopCounts> =>
      (await api.get<AdminShopList>('/api/v1/admin/shops?status=pending&limit=1')).meta.counts,
    staleTime: 60_000,
  });
}
