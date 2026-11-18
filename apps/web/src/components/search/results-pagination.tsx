import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';

/** First, last, current ± 1, with `null` where the ellipsis goes. */
export function pageWindow(current: number, last: number): (number | null)[] {
  const wanted = new Set([1, last, current - 1, current, current + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  for (const [i, p] of pages.entries()) {
    const prev = pages[i - 1];
    if (prev !== undefined && p - prev > 1) result.push(null);
    result.push(p);
  }
  return result;
}

const target = 'min-h-11 min-w-11 cursor-pointer';

/**
 * Real links (crawlable, work without JavaScript, back button works). `hrefFor(page)` keeps the
 * current filters.
 */
export function ResultsPagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  return (
    <Pagination aria-label="Results pages" className="mt-8">
      <PaginationContent className="flex-wrap justify-center">
        {page > 1 && (
          <PaginationItem>
            <PaginationPrevious href={hrefFor(page - 1)} className={target} />
          </PaginationItem>
        )}
        {pageWindow(page, totalPages).map((p, i) =>
          p === null ? (
            <PaginationItem key={`gap-${i}`}>
              <PaginationEllipsis className="size-11" />
            </PaginationItem>
          ) : (
            <PaginationItem key={p}>
              <PaginationLink
                href={hrefFor(p)}
                isActive={p === page}
                aria-label={p === page ? `Page ${p}, current page` : `Page ${p}`}
                className={`${target} tabular-nums`}
              >
                {p}
              </PaginationLink>
            </PaginationItem>
          ),
        )}
        {page < totalPages && (
          <PaginationItem>
            <PaginationNext href={hrefFor(page + 1)} className={target} />
          </PaginationItem>
        )}
      </PaginationContent>
    </Pagination>
  );
}
