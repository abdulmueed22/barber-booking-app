'use client';

import type { BookingDetail, CreateBookingInput, PublicShop, SlotsResponse } from '@barber/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';

/** Keys start with 'bookings'; logout's `clear()` drops them with everything else. */
export const bookingKeys = {
  all: ['bookings'] as const,
  detail: (id: string) => ['bookings', 'detail', id] as const,
  mine: (tab: string, page: number) => ['bookings', 'mine', tab, page] as const,
  shop: (slug: string) => ['bookings', 'shop', slug] as const,
  slots: (shopId: string, date: string, serviceIds: readonly string[], staffId: string | null) =>
    ['bookings', 'slots', shopId, date, serviceIds.join(','), staffId ?? 'any'] as const,
};

/** 404 and 403 are answers, not glitches: never retry them. */
export const retryUnlessClientError = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2;

/** The shop for the booking flow, fetched fresh in the browser (not the cached server fetcher). */
export function useBookableShop(slug: string) {
  return useQuery({
    queryKey: bookingKeys.shop(slug),
    queryFn: () => api.get<PublicShop>(`/api/v1/shops/${encodeURIComponent(slug)}`),
    retry: retryUnlessClientError,
  });
}

type SlotsArgs = {
  shopId: string;
  date: string | null;
  serviceIds: readonly string[];
  staffId: string | null;
  enabled: boolean;
};

/** One day's free slots. Refetches on focus and every 60 s while visible, so stale slots are rare. */
export function useSlots({ shopId, date, serviceIds, staffId, enabled }: SlotsArgs) {
  return useQuery({
    queryKey: bookingKeys.slots(shopId, date ?? '', serviceIds, staffId),
    queryFn: () => {
      const params = new URLSearchParams({ date: date ?? '', serviceIds: serviceIds.join(',') });
      if (staffId) params.set('staffId', staffId);
      return api.get<SlotsResponse>(`/api/v1/shops/${shopId}/slots?${params.toString()}`);
    },
    enabled: enabled && date !== null && serviceIds.length > 0,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: retryUnlessClientError,
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateBookingInput) => api.post<BookingDetail>('/api/v1/bookings', body),
    onSuccess: (booking) => {
      queryClient.setQueryData(bookingKeys.detail(booking.id), booking);
      void queryClient.invalidateQueries({ queryKey: ['bookings', 'mine'] });
    },
  });
}

export function useBooking(id: string) {
  return useQuery({
    queryKey: bookingKeys.detail(id),
    queryFn: () => api.get<BookingDetail>(`/api/v1/bookings/${encodeURIComponent(id)}`),
    retry: retryUnlessClientError,
  });
}
