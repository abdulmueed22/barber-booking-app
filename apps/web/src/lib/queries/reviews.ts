'use client';

import type {
  CreateReviewInput,
  MyReview,
  Paginated,
  ReportReviewInput,
  ReportReviewResponse,
  UpdateReviewInput,
} from '@barber/shared';
import { REVIEW_PAGE_LIMIT } from '@barber/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { bookingKeys } from './bookings';

/** Keys start with 'reviews'; logout's `clear()` drops them with everything else. */
export const reviewKeys = {
  all: ['reviews'] as const,
  mine: (page: number) => ['reviews', 'mine', page] as const,
};

/** `GET /reviews/me`: the customer's reviews, newest first. */
export function useMyReviews(page: number) {
  return useQuery({
    queryKey: reviewKeys.mine(page),
    queryFn: () =>
      api.get<Paginated<MyReview>>(`/api/v1/reviews/me?page=${page}&limit=${REVIEW_PAGE_LIMIT}`),
  });
}

/** A review changes the booking's review state and My reviews, so both refetch. */
function refreshAfterReview(queryClient: QueryClient, bookingId: string) {
  void queryClient.invalidateQueries({ queryKey: ['bookings', 'mine'] });
  void queryClient.invalidateQueries({ queryKey: bookingKeys.detail(bookingId) });
  void queryClient.invalidateQueries({ queryKey: ['reviews', 'mine'] });
}

export function useCreateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ bookingId, ...body }: CreateReviewInput & { bookingId: string }) =>
      api.post<MyReview>(`/api/v1/bookings/${encodeURIComponent(bookingId)}/review`, body),
    onSuccess: (review) => refreshAfterReview(queryClient, review.bookingId),
  });
}

export function useUpdateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UpdateReviewInput & { id: string }) =>
      api.patch<MyReview>(`/api/v1/reviews/${encodeURIComponent(id)}`, body),
    onSuccess: (review) => refreshAfterReview(queryClient, review.bookingId),
  });
}

/** Refreshes the booking and My reviews after a review error that means the page is stale. */
export function useRefreshReviewState() {
  const queryClient = useQueryClient();
  return (bookingId: string) => refreshAfterReview(queryClient, bookingId);
}

export function useReportReview() {
  return useMutation({
    mutationFn: ({ id, ...body }: ReportReviewInput & { id: string }) =>
      api.post<ReportReviewResponse>(`/api/v1/reviews/${encodeURIComponent(id)}/report`, body),
  });
}
