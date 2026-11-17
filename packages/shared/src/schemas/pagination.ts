import { z } from 'zod';

export const MAX_PAGE_LIMIT = 50;

/** `?page=&limit=` for every list endpoint (ARCHITECTURE §5: limit max 50). */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** List response shape: `{ data, meta: { page, limit, total } }`. */
export type Paginated<T> = {
  data: T[];
  meta: { page: number; limit: number; total: number };
};
