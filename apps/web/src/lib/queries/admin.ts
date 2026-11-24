'use client';

import type {
  AdminAction,
  AdminBookingList,
  AdminCategory,
  AdminCity,
  AdminLogList,
  AdminPhotoItem,
  AdminPhotoList,
  AdminReviewItem,
  AdminReviewList,
  AdminShopCounts,
  AdminStats,
  StatsRange,
  AdminShopDetail,
  AdminShopList,
  AdminUserDetail,
  AdminUserList,
  BookingStatus,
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

// ---- 9.4 moderation ----

export function useAdminReviews(view: 'reported' | 'hidden', page: number) {
  return useQuery({
    queryKey: [...adminKeys.reviews, view, page],
    queryFn: () => api.get<AdminReviewList>(`/api/v1/admin/reviews${toQuery({ view, page })}`),
    placeholderData: keepPreviousData,
  });
}

export function useModerateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      action: 'hide' | 'unhide' | 'keep';
      reason?: string | undefined;
    }) => api.patch<AdminReviewItem>(`/api/v1/admin/reviews/${encodeURIComponent(id)}`, body),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.reviews });
      void queryClient.invalidateQueries({ queryKey: adminKeys.logs });
    },
  });
}

export type PhotoListParams = {
  view: 'visible' | 'hidden';
  shopId?: string | undefined;
  page: number;
};

export function useAdminPhotos(params: PhotoListParams) {
  return useQuery({
    queryKey: [...adminKeys.photos, params],
    queryFn: () => api.get<AdminPhotoList>(`/api/v1/admin/photos${toQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useModeratePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'hide' | 'unhide' }) =>
      api.patch<AdminPhotoItem>(`/api/v1/admin/photos/${encodeURIComponent(id)}`, { action }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.photos });
      void queryClient.invalidateQueries({ queryKey: adminKeys.logs });
    },
  });
}

/** Approved shops matching `q`, for the shop pickers of the photo and booking filters. */
export function useShopOptions(q: string, enabled: boolean) {
  return useQuery({
    queryKey: [...adminKeys.shops, 'options', q],
    queryFn: async () =>
      (
        await api.get<AdminShopList>(
          `/api/v1/admin/shops${toQuery({ status: 'approved', q: q || undefined, limit: 8 })}`,
        )
      ).data,
    enabled,
    staleTime: 60_000,
  });
}

// ---- 9.5 stats ----

export function useAdminStats(range: StatsRange) {
  return useQuery({
    queryKey: [...adminKeys.stats, range],
    queryFn: () => api.get<AdminStats>(`/api/v1/admin/stats${toQuery({ range })}`),
    placeholderData: keepPreviousData,
  });
}

// ---- 9.6 bookings ----

export type BookingListParams = {
  shopId?: string | undefined;
  status?: BookingStatus | undefined;
  from?: string | undefined;
  to?: string | undefined;
  q?: string | undefined;
  page: number;
};

export function useAdminBookings(params: BookingListParams) {
  return useQuery({
    queryKey: [...adminKeys.bookings, params],
    queryFn: () => api.get<AdminBookingList>(`/api/v1/admin/bookings${toQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

// ---- 9.8 activity log ----

export type LogListParams = {
  adminId?: string | undefined;
  action?: AdminAction | undefined;
  from?: string | undefined;
  to?: string | undefined;
  page: number;
};

export function useAdminLogs(params: LogListParams) {
  return useQuery({
    queryKey: [...adminKeys.logs, params],
    queryFn: () => api.get<AdminLogList>(`/api/v1/admin/logs${toQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

/** Every admin account, for the log's admin filter. */
export function useAdminAccounts() {
  return useQuery({
    queryKey: [...adminKeys.users, 'admins'],
    queryFn: async () =>
      (await api.get<AdminUserList>('/api/v1/admin/users?role=admin&limit=50')).data,
    staleTime: 5 * 60_000,
  });
}

// ---- 9.7 categories and cities ----

export type CatalogKind = 'categories' | 'cities';

export function useAdminCatalog(kind: CatalogKind) {
  return useQuery({
    queryKey: kind === 'categories' ? adminKeys.categories : adminKeys.cities,
    queryFn: async () =>
      (await api.get<{ data: (AdminCategory | AdminCity)[] }>(`/api/v1/admin/${kind}`)).data,
  });
}

export type CatalogChange = {
  name?: string | undefined;
  sortOrder?: number | undefined;
  isActive?: boolean | undefined;
};

/** Create (no id) or update a category or city. Refreshes the admin and public lists. */
export function useSaveCatalogItem(kind: CatalogKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: CatalogChange & { id?: string | undefined }) =>
      id
        ? api.patch<AdminCategory | AdminCity>(
            `/api/v1/admin/${kind}/${encodeURIComponent(id)}`,
            body,
          )
        : api.post<AdminCategory | AdminCity>(`/api/v1/admin/${kind}`, body),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: kind === 'categories' ? adminKeys.categories : adminKeys.cities,
      });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
      void queryClient.invalidateQueries({ queryKey: ['cities'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.logs });
    },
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
