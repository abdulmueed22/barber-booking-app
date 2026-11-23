'use client';

import type {
  BarberBooking,
  BarberBookingAction,
  BarberCalendar,
  BarberDashboard,
  BookingStatus,
  CalendarView,
  CreateWalkInInput,
  Paginated,
} from '@barber/shared';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { api } from '@/lib/api';
import { retryUnlessClientError } from '@/lib/queries/bookings';

/** Keys start with 'barber', so logout's `clear()` drops them with the rest of the barber area. */
export const barberBookingKeys = {
  calendarAll: ['barber', 'calendar'] as const,
  calendar: (date: string, view: CalendarView) => ['barber', 'calendar', date, view] as const,
  listAll: ['barber', 'bookings'] as const,
  list: (query: string) => ['barber', 'bookings', query] as const,
  detail: (id: string) => ['barber', 'booking', id] as const,
  dashboard: ['barber', 'dashboard'] as const,
};

/** Every cache that can hold a barber booking; actions and walk-ins refresh all of them. */
const BOOKING_CACHES: readonly QueryKey[] = [
  barberBookingKeys.calendarAll,
  barberBookingKeys.listAll,
  ['barber', 'booking'],
  barberBookingKeys.dashboard,
];

/** New online bookings appear without a reload (spec 6.2 behaviour 2). */
const LIVE = { refetchInterval: 60_000, refetchOnWindowFocus: true } as const;

export function useBarberCalendar(date: string, view: CalendarView) {
  return useQuery({
    queryKey: barberBookingKeys.calendar(date, view),
    queryFn: () =>
      api.get<BarberCalendar>(`/api/v1/barber/bookings/calendar?date=${date}&view=${view}`),
    retry: retryUnlessClientError,
    placeholderData: (previous) => previous,
    ...LIVE,
  });
}

/** `query` is the URL query string of `GET /barber/bookings`, built by `filtersToQuery`. */
export function useBarberBookings(query: string) {
  return useQuery({
    queryKey: barberBookingKeys.list(query),
    queryFn: () => api.get<Paginated<BarberBooking>>(`/api/v1/barber/bookings?${query}`),
    retry: retryUnlessClientError,
    placeholderData: (previous) => previous,
    ...LIVE,
  });
}

export function useBarberDashboard() {
  return useQuery({
    queryKey: barberBookingKeys.dashboard,
    queryFn: () => api.get<BarberDashboard>('/api/v1/barber/dashboard'),
    retry: retryUnlessClientError,
    ...LIVE,
  });
}

/** Booking ids with an action in flight: their blocks show a spinner and disable their buttons. */
export const pendingActionKey = ['barber', 'pending-actions'] as const;

const ACTION_PATH: Record<BarberBookingAction, string> = {
  confirm: 'confirm',
  complete: 'complete',
  no_show: 'no-show',
  cancel: 'cancel',
};

const ACTION_STATUS: Record<BarberBookingAction, BookingStatus> = {
  confirm: 'confirmed',
  complete: 'completed',
  no_show: 'no_show',
  cancel: 'cancelled',
};

export const ACTION_SUCCESS: Record<BarberBookingAction, string> = {
  confirm: 'Booking confirmed',
  complete: 'Marked completed',
  no_show: 'Marked no-show',
  cancel: 'Booking cancelled',
};

type Patch = (booking: BarberBooking) => BarberBooking;

/** Applies `patch` to booking `id` wherever it is cached: calendar, lists, detail and dashboard. */
export function patchBookingEverywhere(queryClient: QueryClient, id: string, patch: Patch): void {
  const apply = (b: BarberBooking) => (b.id === id ? patch(b) : b);
  queryClient.setQueriesData<BarberCalendar>({ queryKey: barberBookingKeys.calendarAll }, (old) =>
    old ? { ...old, bookings: old.bookings.map(apply) } : old,
  );
  queryClient.setQueriesData<Paginated<BarberBooking>>(
    { queryKey: barberBookingKeys.listAll },
    (old) => (old ? { ...old, data: old.data.map(apply) } : old),
  );
  queryClient.setQueriesData<BarberBooking>({ queryKey: ['barber', 'booking'] }, (old) =>
    old ? apply(old) : old,
  );
  queryClient.setQueriesData<BarberDashboard>({ queryKey: barberBookingKeys.dashboard }, (old) =>
    old
      ? {
          ...old,
          todayBookings: old.todayBookings.map(apply),
          nextCustomer: old.nextCustomer ? apply(old.nextCustomer) : null,
        }
      : old,
  );
}

type ActionVars = { booking: BarberBooking; action: BarberBookingAction; reason?: string };

/**
 * Optimistic status change (BUILDPLAN 6.2 *Done when*): the new status shows at once, rolls back on error,
 * and every booking cache is refetched when the request settles.
 */
export function useBarberBookingAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ booking, action, reason }: ActionVars) =>
      api.post<BarberBooking>(
        `/api/v1/barber/bookings/${booking.id}/${ACTION_PATH[action]}`,
        action === 'cancel' ? { reason } : undefined,
      ),
    onMutate: async ({ booking, action }) => {
      await Promise.all(BOOKING_CACHES.map((queryKey) => queryClient.cancelQueries({ queryKey })));
      const snapshots = BOOKING_CACHES.flatMap((queryKey) =>
        queryClient.getQueriesData({ queryKey }),
      );
      patchBookingEverywhere(queryClient, booking.id, (b) => ({
        ...b,
        status: ACTION_STATUS[action],
        actions: [],
      }));
      queryClient.setQueryData<string[]>(pendingActionKey, (ids = []) => [...ids, booking.id]);
      return { snapshots };
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.snapshots ?? []) queryClient.setQueryData(key, data);
    },
    onSuccess: (fresh) => {
      patchBookingEverywhere(queryClient, fresh.id, () => fresh);
    },
    onSettled: (_data, _error, { booking }) => {
      queryClient.setQueryData<string[]>(pendingActionKey, (ids = []) =>
        ids.filter((id) => id !== booking.id),
      );
      for (const queryKey of BOOKING_CACHES) void queryClient.invalidateQueries({ queryKey });
    },
  });
}

/** True while an action on `id` is in flight. */
export function useActionPending(id: string): boolean {
  const { data } = useQuery<string[]>({
    queryKey: pendingActionKey,
    queryFn: () => [],
    initialData: [],
    staleTime: Infinity,
  });
  return data.includes(id);
}

export function useCreateWalkIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateWalkInInput) =>
      api.post<BarberBooking>('/api/v1/barber/bookings/walk-in', body),
    onSuccess: () => {
      for (const queryKey of BOOKING_CACHES) void queryClient.invalidateQueries({ queryKey });
    },
  });
}
