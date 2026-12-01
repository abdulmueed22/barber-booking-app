'use client';

import { shopStatusSchema, type AdminShopListItem, type ShopStatus } from '@barber/shared';
import { CircleCheck, Store } from 'lucide-react';
import Link from 'next/link';
import { RatingStars } from '@/components/shop/rating-stars';
import { cn } from '@/lib/utils';
import { adminDate, pageParam } from '@/lib/admin-format';
import { useAdminShopCounts, useAdminShops } from '@/lib/queries/admin';
import { DataTable, type DataColumn } from '../data-table';
import { DataTablePagination } from '../data-table-pagination';
import { SearchInput } from '../search-input';
import { ShopStatusBadge } from '../status-badge';
import { useUrlState } from '../use-url-state';

const TABS: { status: ShopStatus; label: string }[] = [
  { status: 'pending', label: 'Pending' },
  { status: 'approved', label: 'Approved' },
  { status: 'rejected', label: 'Rejected' },
  { status: 'suspended', label: 'Suspended' },
];

const EMPTY: Record<ShopStatus, string> = {
  pending: 'No shops waiting for approval',
  approved: 'No approved shops',
  rejected: 'No rejected shops',
  suspended: 'No suspended shops',
};

function columns(status: ShopStatus): DataColumn<AdminShopListItem>[] {
  return [
    {
      key: 'shop',
      header: 'Shop',
      cell: (s) => (
        <span className="flex min-w-0 flex-col">
          <Link
            href={`/admin/shops/${s.id}`}
            className="cursor-pointer truncate font-medium text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {s.name}
          </Link>
          <span className="truncate text-sm text-muted-foreground">
            {[s.area, s.city].filter(Boolean).join(', ') || 'No address yet'}
          </span>
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      cell: (s) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{s.ownerName}</span>
          <span className="truncate text-sm text-muted-foreground">{s.ownerEmail}</span>
          {!s.ownerActive ? (
            <span className="text-sm font-medium text-destructive-text">Owner deactivated</span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'date',
      header: status === 'pending' ? 'Submitted' : status === 'approved' ? 'Approved' : 'Submitted',
      className: 'tabular-nums whitespace-nowrap',
      cell: (s) => adminDate(status === 'approved' ? s.approvedAt : s.submittedAt),
    },
    ...(status === 'approved'
      ? [
          {
            key: 'rating',
            header: 'Rating',
            cell: (s: AdminShopListItem) => <RatingStars avg={s.avgRating} count={s.reviewCount} />,
          },
        ]
      : []),
    { key: 'status', header: 'Status', cell: (s) => <ShopStatusBadge status={s.status} /> },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      hideLabelOnMobile: true,
      cell: (s) => (
        <Link
          href={`/admin/shops/${s.id}`}
          className="inline-flex h-11 cursor-pointer items-center justify-center rounded-lg border border-border px-4 text-sm font-medium transition-colors duration-200 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Review<span className="sr-only"> {s.name}</span>
        </Link>
      ),
    },
  ];
}

/** `/admin/shops` (task 9.2): status tabs with counts, search, and the queue table. */
export function ShopList() {
  const url = useUrlState();
  const parsed = shopStatusSchema.safeParse(url.get('status'));
  const status: ShopStatus = parsed.success ? parsed.data : 'pending';
  const q = url.get('q') ?? '';
  const page = pageParam(url.get('page') ?? null);
  const list = useAdminShops({ status, q: q || undefined, page });
  const counts = useAdminShopCounts();

  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Shop status" className="-mx-1 overflow-x-auto px-1">
        <ul className="flex w-max gap-1 rounded-xl bg-muted p-1">
          {TABS.map((tab) => {
            const active = tab.status === status;
            const count = counts.data?.[tab.status];
            return (
              <li key={tab.status}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => url.set({ status: tab.status === 'pending' ? null : tab.status })}
                  className={cn(
                    'inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                    active
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                  {count !== undefined ? (
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs tabular-nums',
                        active && tab.status === 'pending' && count > 0
                          ? 'bg-warning text-warning-foreground'
                          : 'bg-background',
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <SearchInput
        label="Search shops"
        placeholder="Shop name, city, area or owner email"
        value={q}
        onChange={(value) => url.set({ q: value })}
      />

      <DataTable
        label="Shops"
        columns={columns(status)}
        rows={list.data?.data}
        rowKey={(s) => s.id}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={{
          icon: status === 'pending' ? CircleCheck : Store,
          title: q ? 'No shops match this search' : EMPTY[status],
          hint: status === 'pending' && !q ? 'New submissions show up here.' : undefined,
        }}
      />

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
