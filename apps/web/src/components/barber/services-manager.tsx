'use client';

import type { ServiceItem } from '@barber/shared';
import { ArrowDown, ArrowUp, Pencil, Plus, Scissors, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDuration, formatPrice } from '@/lib/format';
import { apiErrorMessage } from '@/lib/form-errors';
import {
  useCategories,
  useReorderServices,
  useServices,
  useUpdateService,
} from '@/lib/queries/barber';
import { DeleteServiceDialog, ServiceDialog } from './service-dialog';

type DialogState = { mode: 'closed' } | { mode: 'add' } | { mode: 'edit'; service: ServiceItem };

function move(ids: readonly string[], index: number, delta: number): string[] {
  const next = [...ids];
  const [item] = next.splice(index, 1);
  next.splice(index + delta, 0, item!);
  return next;
}

/**
 * The shop's services: table from 768 px, cards below. Move up and down buttons reorder,
 * so no control depends on dragging. Used by wizard step 4 and /barber/services.
 */
/** `cards` = always the card list (the narrow onboarding wizard, where the table would scroll sideways; task 11.3). */
export function ServicesManager({ layout = 'auto' }: { layout?: 'auto' | 'cards' } = {}) {
  const services = useServices();
  const categories = useCategories();
  const update = useUpdateService();
  const reorder = useReorderServices();
  const [dialog, setDialog] = useState<DialogState>({ mode: 'closed' });
  const [deleting, setDeleting] = useState<ServiceItem | null>(null);

  const list = services.data ?? [];

  async function toggleVisible(service: ServiceItem, isActive: boolean) {
    try {
      await update.mutateAsync({ id: service.id, body: { isActive } });
      toast.success(isActive ? `${service.name} is visible` : `${service.name} is hidden`);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  }

  async function shift(index: number, delta: number) {
    try {
      await reorder.mutateAsync(
        move(
          list.map((s) => s.id),
          index,
          delta,
        ),
      );
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        {list.length === 1 ? '1 service' : `${list.length} services`}
      </p>
      <Button type="button" onClick={() => setDialog({ mode: 'add' })}>
        <Plus aria-hidden="true" />
        Add service
      </Button>
    </div>
  );

  const rowActions = (service: ServiceItem, index: number) => (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Move ${service.name} up`}
        disabled={index === 0 || reorder.isPending}
        onClick={() => void shift(index, -1)}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Move ${service.name} down`}
        disabled={index === list.length - 1 || reorder.isPending}
        onClick={() => void shift(index, 1)}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Edit ${service.name}`}
        onClick={() => setDialog({ mode: 'edit', service })}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Delete ${service.name}`}
        className="text-destructive-text hover:text-destructive-text"
        onClick={() => setDeleting(service)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );

  const visibleSwitch = (service: ServiceItem) => (
    <Switch
      checked={service.isActive}
      onCheckedChange={(checked) => void toggleVisible(service, checked)}
      aria-label={`${service.name} visible to customers`}
      className="cursor-pointer data-[state=checked]:bg-brand"
    />
  );

  let body;
  if (services.isPending) {
    body = (
      <div role="status" aria-label="Loading services" className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  } else if (services.isError) {
    body = (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Your services could not be loaded.
          <Button type="button" variant="outline" onClick={() => void services.refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (list.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center">
        <Scissors aria-hidden="true" className="size-8 text-muted-foreground" />
        <p className="font-medium">No services yet</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Add the cuts and treatments you offer, with how long they take and what they cost.
        </p>
        <Button type="button" onClick={() => setDialog({ mode: 'add' })}>
          <Plus aria-hidden="true" />
          Add service
        </Button>
      </div>
    );
  } else {
    body = (
      <>
        <div
          className={
            layout === 'cards' ? 'hidden' : 'hidden rounded-xl border border-border lg:block'
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Visible</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((service, index) => (
                <TableRow key={service.id}>
                  <TableCell className="font-medium">{service.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {service.categoryName ?? '—'}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatDuration(service.durationMin)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPrice(service.price)}
                  </TableCell>
                  <TableCell>{visibleSwitch(service)}</TableCell>
                  <TableCell>{rowActions(service, index)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ul
          className={layout === 'cards' ? 'flex flex-col gap-3' : 'flex flex-col gap-3 lg:hidden'}
        >
          {list.map((service, index) => (
            <li
              key={service.id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <p className="font-medium">{service.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {formatDuration(service.durationMin)} · {formatPrice(service.price)}
                  </p>
                  {service.categoryName ? (
                    <Badge variant="secondary" className="w-fit">
                      {service.categoryName}
                    </Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  {visibleSwitch(service)}
                  <span className="text-sm text-muted-foreground">
                    {service.isActive ? 'Visible' : 'Hidden'}
                  </span>
                </div>
              </div>
              {rowActions(service, index)}
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {services.isSuccess && list.length > 0 ? header : null}
      {body}
      {dialog.mode !== 'closed' ? (
        <ServiceDialog
          key={dialog.mode === 'edit' ? dialog.service.id : 'new'}
          open
          onOpenChange={(open) => !open && setDialog({ mode: 'closed' })}
          service={dialog.mode === 'edit' ? dialog.service : undefined}
          categories={categories.data ?? []}
          onSaved={(saved) =>
            toast.success(dialog.mode === 'edit' ? 'Service saved' : `${saved.name} added`)
          }
        />
      ) : null}
      <DeleteServiceDialog service={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
    </div>
  );
}
