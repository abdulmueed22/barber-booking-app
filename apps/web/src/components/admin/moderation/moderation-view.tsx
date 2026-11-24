'use client';

import { MessageSquareOff } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { pageParam } from '@/lib/admin-format';
import { useAdminPhotos, useAdminReviews } from '@/lib/queries/admin';
import { cn } from '@/lib/utils';
import { DataTablePagination } from '../data-table-pagination';
import { ShopPicker } from '../shop-picker';
import { useUrlState } from '../use-url-state';
import { PhotoModerationGrid } from './photo-moderation-grid';
import { ReportedReviewCard } from './reported-review-card';

function ReviewsTab({ view, page }: { view: 'reported' | 'hidden'; page: number }) {
  const url = useUrlState();
  const list = useAdminReviews(view, page);

  return (
    <div className="flex flex-col gap-4">
      <ToggleGroup
        type="single"
        variant="outline"
        aria-label="Which reviews"
        value={view}
        onValueChange={(value) => value && url.set({ view: value === 'reported' ? null : value })}
        className="w-fit"
      >
        <ToggleGroupItem value="reported" className="h-11 cursor-pointer px-4">
          Reported
        </ToggleGroupItem>
        <ToggleGroupItem value="hidden" className="h-11 cursor-pointer px-4">
          Hidden
        </ToggleGroupItem>
      </ToggleGroup>

      {list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Reviews could not be loaded.
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="cursor-pointer"
              onClick={() => void list.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : list.isPending ? (
        <div role="status" aria-label="Loading reviews" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : list.data.data.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <MessageSquareOff aria-hidden="true" className="size-8 text-muted-foreground" />
          <p className="font-medium">
            {view === 'reported' ? 'No reported reviews. Nice and quiet.' : 'No hidden reviews'}
          </p>
        </div>
      ) : (
        <>
          <ul
            aria-label={view === 'reported' ? 'Reported reviews' : 'Hidden reviews'}
            className="flex flex-col gap-4"
          >
            {list.data.data.map((r) => (
              <li key={r.id}>
                <ReportedReviewCard review={r} />
              </li>
            ))}
          </ul>
          <DataTablePagination
            page={list.data.meta.page}
            limit={list.data.meta.limit}
            total={list.data.meta.total}
            onPageChange={(p) => url.set({ page: p })}
          />
        </>
      )}
    </div>
  );
}

function PhotosTab({ view, page }: { view: 'visible' | 'hidden'; page: number }) {
  const url = useUrlState();
  const shopId = url.get('shopId');
  const shopName = url.get('shopName');
  const list = useAdminPhotos({ view, shopId, page });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Which photos"
          value={view}
          onValueChange={(value) => value && url.set({ view: value === 'visible' ? null : value })}
          className="w-fit"
        >
          <ToggleGroupItem value="visible" className="h-11 cursor-pointer px-4">
            Visible
          </ToggleGroupItem>
          <ToggleGroupItem value="hidden" className="h-11 cursor-pointer px-4">
            Hidden
          </ToggleGroupItem>
        </ToggleGroup>
        <ShopPicker
          value={shopId ? { id: shopId, name: shopName ?? 'Selected shop' } : null}
          onChange={(shop) => url.set({ shopId: shop?.id, shopName: shop?.name })}
        />
      </div>
      {list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Photos could not be loaded.
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="cursor-pointer"
              onClick={() => void list.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <PhotoModerationGrid
          photos={list.data?.data}
          isLoading={list.isPending}
          empty={view === 'hidden' ? 'No hidden photos' : 'No photos uploaded yet'}
        />
      )}
      {list.data ? (
        <DataTablePagination
          page={list.data.meta.page}
          limit={list.data.meta.limit}
          total={list.data.meta.total}
          onPageChange={(p) => url.set({ page: p })}
        />
      ) : null}
    </div>
  );
}

const TABS = [
  { value: 'reviews', label: 'Reviews' },
  { value: 'photos', label: 'Photos' },
] as const;

/** `/admin/reviews` (task 9.4): reported and hidden reviews, and the gallery photo stream. */
export function ModerationView() {
  const url = useUrlState();
  const tab = url.get('tab') === 'photos' ? 'photos' : 'reviews';
  const viewParam = url.get('view');
  const page = pageParam(url.get('page') ?? null);

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Moderation sections">
        <ul className="flex w-max gap-1 rounded-xl bg-muted p-1">
          {TABS.map((t) => {
            const active = t.value === tab;
            return (
              <li key={t.value}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() =>
                    url.set({
                      tab: t.value === 'reviews' ? null : t.value,
                      view: null,
                      shopId: null,
                      shopName: null,
                    })
                  }
                  className={cn(
                    'inline-flex h-11 cursor-pointer items-center rounded-lg px-4 text-sm font-medium transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                    active
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {tab === 'reviews' ? (
        <ReviewsTab view={viewParam === 'hidden' ? 'hidden' : 'reported'} page={page} />
      ) : (
        <PhotosTab view={viewParam === 'hidden' ? 'hidden' : 'visible'} page={page} />
      )}
    </div>
  );
}
