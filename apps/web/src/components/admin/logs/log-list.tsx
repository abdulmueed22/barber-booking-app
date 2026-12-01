'use client';

import {
  ADMIN_ACTION_LABELS,
  ADMIN_ACTIONS,
  adminActionSchema,
  type AdminLogEntry,
} from '@barber/shared';
import { History } from 'lucide-react';
import Link from 'next/link';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { adminDateTime, pageParam } from '@/lib/admin-format';
import { useAdminAccounts, useAdminLogs } from '@/lib/queries/admin';
import { DataTable, type DataColumn } from '../data-table';
import { DataTablePagination } from '../data-table-pagination';
import { useUrlState } from '../use-url-state';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "Reason: Spam · from pending to approved" from the stored details (label is shown on its own). */
export function detailSummary(details: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof details.reason === 'string') parts.push(`Reason: ${details.reason}`);
  if (typeof details.from === 'string' && typeof details.to === 'string') {
    parts.push(`${details.from} → ${details.to}`);
  }
  if (typeof details.shopsUpdated === 'number') parts.push(`${details.shopsUpdated} shops renamed`);
  return parts.join(' · ');
}

const COLUMNS: DataColumn<AdminLogEntry>[] = [
  {
    key: 'time',
    header: 'Time',
    className: 'whitespace-nowrap tabular-nums',
    cell: (l) => <time dateTime={l.createdAt}>{adminDateTime(l.createdAt)}</time>,
  },
  {
    key: 'admin',
    header: 'Admin',
    cell: (l) => (
      <span className="flex min-w-0 flex-col">
        <span>{l.admin.name}</span>
        <span className="truncate text-sm text-muted-foreground">{l.admin.email}</span>
      </span>
    ),
  },
  {
    key: 'action',
    header: 'Action',
    cell: (l) => (
      <span className="inline-flex w-fit rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium whitespace-nowrap">
        {l.actionLabel}
      </span>
    ),
  },
  {
    key: 'target',
    header: 'Target',
    cell: (l) =>
      l.targetHref ? (
        <Link
          href={l.targetHref}
          className="cursor-pointer break-words underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {l.label || l.targetType}
        </Link>
      ) : (
        <span className="break-words">{l.label || l.targetType}</span>
      ),
  },
  {
    key: 'details',
    header: 'Details',
    className: 'max-w-72',
    cell: (l) => {
      const text = detailSummary(l.details);
      return text ? (
        <span className="line-clamp-2 text-sm break-words" title={text}>
          {text}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
  },
];

/** `/admin/logs` (task 9.8): every admin action, filtered by admin, action and dates. */
export function LogList() {
  const id = useId();
  const url = useUrlState();
  const admins = useAdminAccounts();
  const adminId = url.get('adminId');
  const actionParse = adminActionSchema.safeParse(url.get('action'));
  const action = actionParse.success ? actionParse.data : undefined;
  const fromParam = url.get('from');
  const toParam = url.get('to');
  const from = fromParam && DATE.test(fromParam) ? fromParam : undefined;
  const to = toParam && DATE.test(toParam) ? toParam : undefined;
  const rangeError = from && to && to < from ? 'The end date is before the start date.' : null;
  const page = pageParam(url.get('page') ?? null);
  const list = useAdminLogs({ adminId, action, from, to: rangeError ? undefined : to, page });
  const filtered = Boolean(adminId || action || from || to);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-admin`} className="text-sm">
            Admin
          </Label>
          <NativeSelect
            id={`${id}-admin`}
            className="h-11"
            value={adminId ?? ''}
            onChange={(e) => url.set({ adminId: e.target.value })}
          >
            <NativeSelectOption value="">All admins</NativeSelectOption>
            {admins.data?.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {a.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-action`} className="text-sm">
            Action
          </Label>
          <NativeSelect
            id={`${id}-action`}
            className="h-11"
            value={action ?? ''}
            onChange={(e) => url.set({ action: e.target.value })}
          >
            <NativeSelectOption value="">All actions</NativeSelectOption>
            {ADMIN_ACTIONS.map((a) => (
              <NativeSelectOption key={a} value={a}>
                {ADMIN_ACTION_LABELS[a]}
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
              onClick={() => url.set({ adminId: null, action: null, from: null, to: null })}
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
        label="Admin activity"
        columns={COLUMNS}
        rows={list.data?.data}
        rowKey={(l) => l.id}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={{
          icon: History,
          title: filtered ? 'No admin activity for these filters' : 'No admin activity yet',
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
