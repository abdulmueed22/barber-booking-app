'use client';

import type { BarberReview, BarberReviewsResponse, ReviewReplyFilter } from '@barber/shared';
import { REVIEW_PAGE_LIMIT } from '@barber/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type BarberReviewFilters = { reply: ReviewReplyFilter; rating: number | null; page: number };

export const DEFAULT_REVIEW_FILTERS: BarberReviewFilters = { reply: 'all', rating: null, page: 1 };

/** Keys start with 'barber' so logout's `clear()` drops them with the other barber data. */
export const barberReviewKeys = {
  all: ['barber', 'reviews'] as const,
  list: (f: BarberReviewFilters) =>
    ['barber', 'reviews', f.reply, f.rating ?? 'any', f.page] as const,
};

/** Reads `?reply=&rating=&page=`; anything unknown falls back to the default. */
export function parseReviewFilters(params: URLSearchParams): BarberReviewFilters {
  const reply = params.get('reply');
  const rating = Number(params.get('rating'));
  const page = Number(params.get('page'));
  return {
    reply: reply === 'unreplied' || reply === 'replied' ? reply : 'all',
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** The URL query for `filters`, without defaults, so the plain page has a clean URL. */
export function reviewFiltersToUrl(f: BarberReviewFilters): string {
  const params = new URLSearchParams();
  if (f.reply !== 'all') params.set('reply', f.reply);
  if (f.rating !== null) params.set('rating', String(f.rating));
  if (f.page > 1) params.set('page', String(f.page));
  return params.toString();
}

export function useBarberReviews(filters: BarberReviewFilters) {
  return useQuery({
    queryKey: barberReviewKeys.list(filters),
    queryFn: () => {
      const params = new URLSearchParams({
        reply: filters.reply,
        page: String(filters.page),
        limit: String(REVIEW_PAGE_LIMIT),
      });
      if (filters.rating !== null) params.set('rating', String(filters.rating));
      return api.get<BarberReviewsResponse>(`/api/v1/barber/reviews?${params.toString()}`);
    },
    placeholderData: keepPreviousData,
  });
}

/** Replaces one review in every cached list page. */
function patchReview(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
  change: (r: BarberReview) => BarberReview,
) {
  queryClient.setQueriesData<BarberReviewsResponse>({ queryKey: barberReviewKeys.all }, (page) =>
    page ? { ...page, data: page.data.map((r) => (r.id === id ? change(r) : r)) } : page,
  );
}

/**
 * Post (`mode: 'create'`) or edit a reply. The card shows the reply at once; an error puts back only this
 * review, and every list refetches afterwards so the summary's unreplied count stays right.
 */
export function useReplyToReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      review,
      reply,
      mode,
    }: {
      review: BarberReview;
      reply: string;
      mode: 'create' | 'edit';
    }) => {
      const path = `/api/v1/barber/reviews/${encodeURIComponent(review.id)}/reply`;
      return mode === 'create'
        ? api.post<BarberReview>(path, { reply })
        : api.patch<BarberReview>(path, { reply });
    },
    onMutate: async ({ review, reply }) => {
      await queryClient.cancelQueries({ queryKey: barberReviewKeys.all });
      patchReview(queryClient, review.id, (r) => ({
        ...r,
        barberReply: reply,
        barberRepliedAt: new Date().toISOString(),
        canReply: false,
        canEditReply: true,
      }));
    },
    onError: (_error, { review }) => patchReview(queryClient, review.id, () => review),
    onSuccess: (fresh) => patchReview(queryClient, fresh.id, () => fresh),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: barberReviewKeys.all }),
  });
}
