'use client';

import type { AdminCategory, AdminCity } from '@barber/shared';
import { MapPin, Pencil, Plus, Tags } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { ApiError } from '@/lib/api';
import { useAdminCatalog, useSaveCatalogItem, type CatalogKind } from '@/lib/queries/admin';
import { cn } from '@/lib/utils';
import { CatalogItemDialog, type CatalogItem } from './catalog-item-dialog';

const COPY: Record<
  CatalogKind,
  { title: string; add: string; empty: string; usage: (n: number) => string; icon: typeof Tags }
> = {
  categories: {
    title: 'Categories',
    add: 'Add category',
    empty: 'No categories yet',
    usage: (n) => `${n} ${n === 1 ? 'service' : 'services'}`,
    icon: Tags,
  },
  cities: {
    title: 'Cities',
    add: 'Add city',
    empty: 'No cities yet',
    usage: (n) => `${n} ${n === 1 ? 'shop' : 'shops'}`,
    icon: MapPin,
  },
};

const usageOf = (row: AdminCategory | AdminCity) =>
  'serviceCount' in row ? row.serviceCount : row.shopCount;

/** One card of `/admin/categories` (task 9.7): the list with an active switch, edit and add. */
export function CatalogList({ kind }: { kind: CatalogKind }) {
  const copy = COPY[kind];
  const list = useAdminCatalog(kind);
  const save = useSaveCatalogItem(kind);
  const [editing, setEditing] = useState<CatalogItem | null | undefined>(undefined);
  const Icon = copy.icon;

  const toggle = (row: AdminCategory | AdminCity, isActive: boolean) =>
    save.mutate(
      { id: row.id, isActive },
      {
        onSuccess: () => toast.success(`${row.name} ${isActive ? 'shown' : 'hidden'} in filters`),
        onError: (error) =>
          toast.error(
            error instanceof ApiError ? error.message : 'Could not save. Please try again.',
          ),
      },
    );

  return (
    <section
      aria-labelledby={`${kind}-title`}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id={`${kind}-title`}
          className="flex items-center gap-2 font-heading text-lg font-semibold"
        >
          <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
          {copy.title}
        </h2>
        <Button type="button" className="h-11 cursor-pointer" onClick={() => setEditing(null)}>
          <Plus aria-hidden="true" />
          {copy.add}
        </Button>
      </div>

      {list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {copy.title} could not be loaded.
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
        <div role="status" aria-label={`Loading ${kind}`} className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      ) : list.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{copy.empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {list.data.map((row) => {
            const usage = usageOf(row);
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-3 py-3">
                <div
                  className={cn(
                    'flex min-w-0 flex-1 flex-col',
                    !row.isActive && 'text-muted-foreground',
                  )}
                >
                  <span className="truncate font-medium">{row.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {row.slug} · {copy.usage(usage)}
                  </span>
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <Switch
                    checked={row.isActive}
                    disabled={save.isPending && save.variables?.id === row.id}
                    onCheckedChange={(checked) => toggle(row, checked)}
                    aria-label={`${row.name} shown in filters`}
                  />
                  <span className="w-14">{row.isActive ? 'Active' : 'Hidden'}</span>
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 cursor-pointer"
                  aria-label={`Edit ${row.name}`}
                  onClick={() =>
                    setEditing({ id: row.id, name: row.name, sortOrder: row.sortOrder, usage })
                  }
                >
                  <Pencil aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      {editing !== undefined ? (
        <CatalogItemDialog
          key={editing?.id ?? 'new'}
          kind={kind}
          item={editing}
          open
          onOpenChange={(open) => !open && setEditing(undefined)}
        />
      ) : null}
    </section>
  );
}
