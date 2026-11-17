import type { HealthResponse } from '@barber/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export const healthQueryKey = ['health'] as const;

/** `GET /api/v1/health` through the Next.js rewrite. A 503 (DB down) throws ApiError. */
export function useHealth() {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: () => apiFetch<HealthResponse>('/api/v1/health'),
  });
}
