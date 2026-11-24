'use client';

import { Loader2 } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { useSaveCatalogItem, type CatalogKind } from '@/lib/queries/admin';

export type CatalogItem = {
  id: string;
  name: string;
  sortOrder: number;
  /** Shops (cities) or services (categories) that use it. */
  usage: number;
};

const NOUN: Record<CatalogKind, string> = { categories: 'category', cities: 'city' };
const MAX: Record<CatalogKind, number> = { categories: 60, cities: 80 };

/** Add or edit one category or city (task 9.7). A name clash (409) shows under the name field. */
export function CatalogItemDialog({
  kind,
  item,
  open,
  onOpenChange,
}: {
  kind: CatalogKind;
  item: CatalogItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const save = useSaveCatalogItem(kind);
  const [name, setName] = useState(item?.name ?? '');
  const [sortOrder, setSortOrder] = useState(String(item?.sortOrder ?? 0));
  const [errors, setErrors] = useState<{ name?: string; sortOrder?: string }>({});
  const noun = NOUN[kind];
  const renamingCity = kind === 'cities' && item && item.usage > 0 && name.trim() !== item.name;

  const submit = async () => {
    const trimmed = name.trim();
    const order = Number(sortOrder);
    const next: typeof errors = {};
    if (trimmed.length < 2) next.name = 'Use at least 2 characters';
    else if (trimmed.length > MAX[kind]) next.name = `Use at most ${MAX[kind]} characters`;
    if (!Number.isInteger(order) || order < 0 || order > 999)
      next.sortOrder = 'Use a whole number from 0 to 999';
    setErrors(next);
    if (next.name || next.sortOrder) return;
    try {
      await save.mutateAsync({
        id: item?.id,
        ...(item && trimmed === item.name ? {} : { name: trimmed }),
        ...(item && order === item.sortOrder ? {} : { sortOrder: order }),
      });
      toast.success(item ? `Saved ${trimmed}` : `Added ${trimmed}`);
      onOpenChange(false);
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === 'CATEGORY_EXISTS' || error.code === 'CITY_EXISTS')
      ) {
        setErrors({ name: error.message });
      } else {
        toast.error(
          error instanceof ApiError ? error.message : 'Could not save. Please try again.',
        );
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{item ? `Edit ${noun}` : `Add ${noun}`}</DialogTitle>
            <DialogDescription>
              {kind === 'cities'
                ? 'Active cities with live shops appear in the search filter.'
                : 'Active categories appear in search filters and the barber service form.'}
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
            <Input
              id={`${id}-name`}
              className="h-11"
              value={name}
              maxLength={MAX[kind] + 10}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={!!errors.name}
              aria-describedby={`${id}-name-help ${id}-name-error`}
            />
            {renamingCity ? (
              <FieldDescription id={`${id}-name-help`}>
                This also renames the city on {item.usage} {item.usage === 1 ? 'shop' : 'shops'}.
              </FieldDescription>
            ) : (
              <span id={`${id}-name-help`} hidden />
            )}
            <FieldError
              id={`${id}-name-error`}
              errors={errors.name ? [{ message: errors.name }] : []}
            />
          </Field>
          <Field data-invalid={!!errors.sortOrder}>
            <FieldLabel htmlFor={`${id}-order`}>Sort order</FieldLabel>
            <Input
              id={`${id}-order`}
              className="h-11 w-32 tabular-nums"
              inputMode="numeric"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              aria-invalid={!!errors.sortOrder}
              aria-describedby={`${id}-order-help ${id}-order-error`}
            />
            <FieldDescription id={`${id}-order-help`}>Lower numbers come first.</FieldDescription>
            <FieldError
              id={`${id}-order-error`}
              errors={errors.sortOrder ? [{ message: errors.sortOrder }] : []}
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 cursor-pointer"
              disabled={save.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="h-11 cursor-pointer" disabled={save.isPending}>
              {save.isPending ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {item ? 'Save' : `Add ${noun}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
