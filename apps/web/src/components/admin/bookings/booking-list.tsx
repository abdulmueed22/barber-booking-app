'use client';

import {
  BOOKING_STATUSES,
  bookingStatusSchema,
  BOOKING_STATUS_LABELS,
  type AdminBookingItem,
} from '@barber/shared';
import { CalendarX2, Footprints } from 'lucide-react';
import { useId, useState } from 'react';
import { BookingStatusBadge } from '@/components/booking/booking-status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { pageParam } from '@/lib/admin-format';
import { formatPrice } from '@/lib/format';
import { useAdminBookings } from '@/lib/queries/admin';
import { DataTable, type DataColumn } from '../data-table';
import { DataTablePagination } from '../data-table-pagination';
import { SearchInput } from '../search-input';
import { ShopPicker } from '../shop-picker';
import { useUrlState } from '../use-url-state';
import { bookingCustomer, bookingWhen, serviceList, zoneHint } from './admin-booking-format';
import { BookingDetailSheet } from './booking-detail-sheet';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function columns(onOpen: (b: AdminBookingItem) => void): DataColumn<AdminBookingItem>[] {
  return [
    {
      key: 'when',
      header: 'When',
      className: 'whitespace-nowrap tabular-nums',
      cell: (b) => (
        <span className="flex flex-col">
          <span className="font-medium">{bookingWhen(b)}</span>
          {zoneHint(b) ? (
            <span className="text-xs text-muted-foreground">{zoneHint(b)}</span>
          ) : null}
        </span>
      ),
    },
    { key: 'shop', header: 'Shop', cell: (b) => b.shop.name },
    {
      key: 'customer',
      header: 'Customer',
      cell: (b) =>
        b.customer ? (
          <span className="flex min-w-0 flex-col">
            <span>{b.customer.name}</span>
            <span className="truncate text-sm text-muted-foreground">{b.customer.email}</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <Footprints aria-hidden="true" className="size-4" />
            {bookingCustomer(b)}
          </span>
        ),
    },
    { key: 'staff', header: 'Barber', cell: (b) => b.staff.name },
    {
      key: 'services',
      header: 'Services',
      className: 'max-w-48',
      cell: (b) => (
        <span className="block truncate" title={serviceList(b)}>
          {serviceList(b)}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      className: 'text-right tabular-nums whitespace-nowrap',
      cell: (b) => formatPrice(b.totalPrice),
    },
    { key: 'status', header: 'Status', cell: (b) => <BookingStatusBadge status={b.status} /> },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      hideLabelOnMobile: true,
      cell: (b) => (
        <Button
          type="button"
          variant="outline"
          className="h-11 cursor-pointer"
          onClick={() => onOpen(b)}
        >
          Details<span className="sr-only"> of the booking at {b.shop.name}</span>
        </Button>
      ),
    },
  ];
}

/** `/admin/bookings` (task 9.6): every booking, filtered by shop, status, dates and customer. */
export function BookingList() {
  const id = useId();
  const url = useUrlState();
  const [open, setOpen] = useState<AdminBookingItem | null>(null);
  const statusParse = bookingStatusSchema.safeParse(url.get('status'));
  const status = statusParse.success ? statusParse.data : undefined;
  const fromParam = url.get('from');
  const toParam = url.get('to');
  const from = fromParam && DATE.test(fromParam) ? fromParam : undefined;
  const to = toParam && DATE.test(toParam) ? toParam : undefined;
  const rangeError = from && to && to < from ? 'The end date is before the start date.' : null;
  const shopId = url.get('shopId');
  const q = url.get('q') ?? '';
  const page = pageParam(url.get('page') ?? null);
  const list = useAdminBookings({
    shopId,
    status,
    from,
    to: rangeError ? undefined : to,
    q: q || undefined,
    page,
  });
  const filtered = Boolean(shopId || status || from || to || q);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
        <SearchInput
          label="Search customer"
          placeholder="Customer name, email or walk-in name"
          value={q}
          onChange={(value) => url.set({ q: value })}
        />
        <ShopPicker
          value={shopId ? { id: shopId, name: url.get('shopName') ?? 'Selected shop' } : null}
          onChange={(shop) => url.set({ shopId: shop?.id, shopName: shop?.name })}
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-status`} className="sr-only">
            Status
          </Label>
          <NativeSelect
            id={`${id}-status`}
            className="h-11"
            value={status ?? ''}
            onChange={(e) => url.set({ status: e.target.value })}
          >
            <NativeSelectOption value="">All statuses</NativeSelectOption>
            {BOOKING_STATUSES.map((s) => (
              <NativeSelectOption key={s} value={s}>
                {BOOKING_STATUS_LABELS[s]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-from`} className="text-sm">
              From
            </Label>
            <Input
              id={`${id}-from`}
              type="date"
              className="h-11 w-40"
              value={from ?? ''}
              onChange={(e) => url.set({ from: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-to`} className="text-sm">
              To
            </Label>
            <Input
              id={`${id}-to`}
              type="date"
              className="h-11 w-40"
              value={to ?? ''}
              min={from}
              aria-invalid={!!rangeError}
              aria-describedby={rangeError ? `${id}-range-error` : undefined}
              onChange={(e) => url.set({ to: e.target.value })}
            />
          </div>
          {filtered ? (
            <Button
              type="button"
              variant="ghost"
              className="h-11 cursor-pointer"
              onClick={() =>
                url.set({
                  q: null,
                  shopId: null,
                  shopName: null,
                  status: null,
                  from: null,
                  to: null,
                })
              }
            >
              Clear
            </Button>
          ) : null}
        </div>
      </div>
      {rangeError ? (
        <p id={`${id}-range-error`} role="alert" className="text-sm text-destructive-text">
          {rangeError}
        </p>
      ) : null}

      <DataTable
        label="Bookings"
        columns={columns(setOpen)}
        rows={list.data?.data}
        rowKey={(b) => b.id}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={{
          icon: CalendarX2,
          title: filtered ? 'No bookings match these filters' : 'No bookings yet',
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
      <BookingDetailSheet booking={open} onOpenChange={(next) => !next && setOpen(null)} />
    </div>
  );
}
