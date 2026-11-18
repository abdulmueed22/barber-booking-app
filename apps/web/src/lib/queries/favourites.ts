'use client';

import type { ListResponse, Paginated, ShopCard } from '@barber/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Keys start with 'favourites'; logout's `clear()` drops them with everything else. */
export const favouriteKeys = {
  ids: ['favourites', 'ids'] as const,
  list: (page: number) => ['favourites', 'list', page] as const,
  lists: ['favourites', 'list'] as const,
};

/** Ids of the customer's saved shops. Only enabled for customers. */
export function useFavouriteIds(enabled: boolean) {
  return useQuery({
    queryKey: favouriteKeys.ids,
    queryFn: async () => (await api.get<ListResponse<string>>('/api/v1/favourites/ids')).data,
    enabled,
    staleTime: 60_000,
  });
}

export function useFavourites(page: number) {
  return useQuery({
    queryKey: favouriteKeys.list(page),
    queryFn: () => api.get<Paginated<ShopCard>>(`/api/v1/favourites?page=${page}&limit=12`),
  });
}

type Toggle = { shopId: string; save: boolean };

/** Save or remove with an optimistic update of the ids; rolls back on error. */
export function useToggleFavourite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, save }: Toggle) =>
      save
        ? api.post<void>(`/api/v1/favourites/${shopId}`)
        : api.delete<void>(`/api/v1/favourites/${shopId}`),
    onMutate: async ({ shopId, save }: Toggle) => {
      await queryClient.cancelQueries({ queryKey: favouriteKeys.ids });
      const previous = queryClient.getQueryData<string[]>(favouriteKeys.ids);
      queryClient.setQueryData<string[]>(favouriteKeys.ids, (ids = []) =>
        save ? [shopId, ...ids.filter((id) => id !== shopId)] : ids.filter((id) => id !== shopId),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context) queryClient.setQueryData(favouriteKeys.ids, context.previous);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: favouriteKeys.lists });
    },
  });
}
