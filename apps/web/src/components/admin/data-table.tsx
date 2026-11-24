'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export type DataColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Classes for both the header and the cells (alignment, width). */
  className?: string;
  /** Hide the column label on the mobile card (e.g. for the title or the actions). */
  hideLabelOnMobile?: boolean;
};

export type EmptyState = { icon: LucideIcon; title: string; hint?: ReactNode; action?: ReactNode };

/**
 * Admin list (task 9.1). From 768 px a semantic table that scrolls sideways inside its card; below that each row
 * is a card, so the page never scrolls sideways at 360 px. The first column is the card title.
 */
export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  isLoading,
  error,
  onRetry,
  empty,
}: {
  /** Accessible name of the table. */
  label: string;
  columns: DataColumn<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  empty: EmptyState;
}) {
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          This list could not be loaded.
          {onRetry ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="cursor-pointer"
              onClick={onRetry}
            >
              Retry
            </Button>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }

  if (isLoading || !rows) {
    return (
      <div role="status" aria-label={`Loading ${label}`} className="flex flex-col gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    const Icon = empty.icon;
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
        <Icon aria-hidden="true" className="size-8 text-muted-foreground" />
        <p className="font-medium">{empty.title}</p>
        {empty.hint ? <p className="text-sm text-muted-foreground">{empty.hint}</p> : null}
        {empty.action}
      </div>
    );
  }

  const [first, ...rest] = columns;

  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-sm md:block">
        <Table aria-label={label}>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={c.className}>
                  {c.header ? c.header : <span className="sr-only">{c.key}</span>}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={rowKey(row)}
                className="transition-colors duration-150 hover:bg-accent"
              >
                {columns.map((c) => (
                  <TableCell key={c.key} className={c.className}>
                    {c.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul aria-label={label} className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm"
          >
            {first ? <div className="min-w-0">{first.cell(row)}</div> : null}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {rest.map((c) =>
                c.hideLabelOnMobile ? (
                  <div key={c.key} className={cn('col-span-2 min-w-0')}>
                    {c.cell(row)}
                  </div>
                ) : (
                  <div key={c.key} className="col-span-2 grid grid-cols-subgrid items-start">
                    <dt className="text-muted-foreground">{c.header}</dt>
                    <dd className="min-w-0">{c.cell(row)}</dd>
                  </div>
                ),
              )}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
