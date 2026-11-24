'use client';

import type {
  Category,
  City,
  CreateServiceInput,
  CreateShopInput,
  CreateStaffInput,
  CreateTimeOffInput,
  ListResponse,
  MyShop,
  ServiceItem,
  ShopHoursDay,
  ShopPhoto,
  StaffMember,
  TimeOffItem,
  UpdateShopInput,
} from '@barber/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';

/** Query keys of the barber area. Everything starts with 'barber', so logout's `clear()` drops it all. */
export const barberKeys = {
  shop: ['barber', 'shop'] as const,
  services: ['barber', 'services'] as const,
  staff: ['barber', 'staff'] as const,
  timeOff: ['barber', 'time-off'] as const,
};
export const categoriesKey = ['categories'] as const;
export const citiesKey = ['cities'] as const;

/** Active cities from the admin list (task 9.7): suggestions for the address form. Public route. */
export function useCities() {
  return useQuery({
    queryKey: citiesKey,
    queryFn: async () => (await api.get<{ data: City[] }>('/api/v1/cities')).data,
    staleTime: 5 * 60_000,
  });
}

/** The barber's shop, or `null` when they have not created one (404 NO_SHOP is not an error here). */
export async function fetchMyShop(): Promise<MyShop | null> {
  try {
    return await api.get<MyShop>('/api/v1/barber/shop');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NO_SHOP') return null;
    throw error;
  }
}

export function useMyShop() {
  return useQuery({ queryKey: barberKeys.shop, queryFn: fetchMyShop });
}

/** Changes to services, staff and photos also change counts and lists inside MyShop. */
function refreshShop(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: barberKeys.shop });
}

function useShopMutation<TBody>(request: (body: TBody) => Promise<MyShop>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (shop) => {
      queryClient.setQueryData(barberKeys.shop, shop);
    },
  });
}

export const useCreateShop = () =>
  useShopMutation((body: CreateShopInput) => api.post<MyShop>('/api/v1/barber/shop', body));

export const useUpdateShop = () =>
  useShopMutation((body: UpdateShopInput) => api.patch<MyShop>('/api/v1/barber/shop', body));

export const useSubmitShop = () =>
  useShopMutation(() => api.post<MyShop>('/api/v1/barber/shop/submit'));

export const useSetBrandImage = (kind: 'logo' | 'cover') =>
  useShopMutation((publicId: string) =>
    api.put<MyShop>(`/api/v1/barber/shop/${kind}`, { publicId }),
  );

export const useRemoveBrandImage = (kind: 'logo' | 'cover') =>
  useShopMutation(() => api.delete<MyShop>(`/api/v1/barber/shop/${kind}`));

export function useSaveHours() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (hours: ShopHoursDay[]) =>
      api.put<{ hours: ShopHoursDay[] }>('/api/v1/barber/shop/hours', { hours }),
    onSuccess: ({ hours }) => {
      queryClient.setQueryData<MyShop | null>(barberKeys.shop, (shop) =>
        shop ? { ...shop, hours } : shop,
      );
    },
  });
}

// Gallery photos

export function useAddPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (publicId: string) =>
      api.post<ShopPhoto>('/api/v1/barber/shop/photos', { publicId }),
    onSuccess: () => refreshShop(queryClient),
  });
}

export function useDeletePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/api/v1/barber/shop/photos/${id}`),
    onSuccess: () => refreshShop(queryClient),
  });
}

export function useReorderPhotos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) =>
      api.put<ListResponse<ShopPhoto>>('/api/v1/barber/shop/photos/order', { ids }),
    onSuccess: ({ data }) => {
      queryClient.setQueryData<MyShop | null>(barberKeys.shop, (shop) =>
        shop ? { ...shop, photos: data } : shop,
      );
    },
  });
}

// Services

export function useServices() {
  return useQuery({
    queryKey: barberKeys.services,
    queryFn: async () => (await api.get<ListResponse<ServiceItem>>('/api/v1/barber/services')).data,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: categoriesKey,
    queryFn: async () => (await api.get<ListResponse<Category>>('/api/v1/categories')).data,
    staleTime: 10 * 60_000,
  });
}

function useServicesMutation<TVars, TResult>(request: (vars: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: barberKeys.services }),
        queryClient.invalidateQueries({ queryKey: barberKeys.staff }),
        refreshShop(queryClient),
      ]);
    },
  });
}

export type ServicePatch = Partial<Omit<CreateServiceInput, 'staffIds' | 'description'>> & {
  description?: string | null;
};

export const useCreateService = () =>
  useServicesMutation((body: CreateServiceInput) =>
    api.post<ServiceItem>('/api/v1/barber/services', body),
  );

export const useUpdateService = () =>
  useServicesMutation(({ id, body }: { id: string; body: ServicePatch }) =>
    api.patch<ServiceItem>(`/api/v1/barber/services/${id}`, body),
  );

export const useDeleteService = () =>
  useServicesMutation((id: string) => api.delete<void>(`/api/v1/barber/services/${id}`));

export const useReorderServices = () =>
  useServicesMutation((ids: string[]) =>
    api.put<ListResponse<ServiceItem>>('/api/v1/barber/services/order', { ids }),
  );

// Staff

export function useStaff() {
  return useQuery({
    queryKey: barberKeys.staff,
    queryFn: async () => (await api.get<ListResponse<StaffMember>>('/api/v1/barber/staff')).data,
  });
}

export type StaffPatch = Partial<CreateStaffInput> & { isActive?: boolean };

export const useCreateStaff = () =>
  useServicesMutation((body: CreateStaffInput) =>
    api.post<StaffMember>('/api/v1/barber/staff', body),
  );

export const useUpdateStaff = () =>
  useServicesMutation(({ id, body }: { id: string; body: StaffPatch }) =>
    api.patch<StaffMember>(`/api/v1/barber/staff/${id}`, body),
  );

export const useDeleteStaff = () =>
  useServicesMutation((id: string) => api.delete<void>(`/api/v1/barber/staff/${id}`));

// Time off

export function useTimeOff() {
  return useQuery({
    queryKey: barberKeys.timeOff,
    queryFn: async () => (await api.get<ListResponse<TimeOffItem>>('/api/v1/barber/time-off')).data,
  });
}

export function useCreateTimeOff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTimeOffInput) =>
      api.post<{ timeOff: TimeOffItem; overlappingBookings: number }>(
        '/api/v1/barber/time-off',
        body,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: barberKeys.timeOff }),
  });
}

export function useDeleteTimeOff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/api/v1/barber/time-off/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: barberKeys.timeOff }),
  });
}
