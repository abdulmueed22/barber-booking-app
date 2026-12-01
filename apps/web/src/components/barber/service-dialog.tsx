'use client';

import type { Category, ServiceItem } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormAlert } from '@/components/auth/form-alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { formatDuration } from '@/lib/format';
import { apiErrorMessage, applyServerErrors } from '@/lib/form-errors';
import { useCreateService, useDeleteService, useUpdateService } from '@/lib/queries/barber';

const NO_CATEGORY = 'none';
const DURATIONS = Array.from({ length: 96 }, (_, i) => (i + 1) * 5);

const serviceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters')
    .max(100, 'Use at most 100 characters'),
  description: z.string().trim().max(500, 'Use at most 500 characters'),
  categoryId: z.string(),
  durationMin: z.string(),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter a price in rupees, e.g. 1200 or 1200.50'),
  isActive: z.boolean(),
});

type ServiceFormValues = z.infer<typeof serviceFormSchema>;
const FIELDS = ['name', 'description', 'categoryId', 'durationMin', 'price'] as const;

function defaultsOf(service?: ServiceItem): ServiceFormValues {
  return {
    name: service?.name ?? '',
    description: service?.description ?? '',
    categoryId: service?.categoryId ?? NO_CATEGORY,
    durationMin: String(service?.durationMin ?? 30),
    price: service ? String(service.price) : '',
    isActive: service?.isActive ?? true,
  };
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing this service; undefined adds a new one. */
  service?: ServiceItem;
  categories: readonly Category[];
  onSaved?: (service: ServiceItem) => void;
};

/** Add or edit one service. Mount with a `key` per service so the form starts fresh. */
export function ServiceDialog({ open, onOpenChange, service, categories, onSaved }: Props) {
  const create = useCreateService();
  const update = useUpdateService();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    mode: 'onTouched',
    defaultValues: defaultsOf(service),
  });
  const { errors } = form.formState;
  const busy = create.isPending || update.isPending;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      name: values.name,
      description: values.description || undefined,
      categoryId: values.categoryId === NO_CATEGORY ? null : values.categoryId,
      durationMin: Number(values.durationMin),
      price: Number(values.price),
      isActive: values.isActive,
    };
    try {
      const saved = service
        ? await update.mutateAsync({
            id: service.id,
            body: { ...body, description: values.description || null },
          })
        : await create.mutateAsync(body);
      onSaved?.(saved);
      onOpenChange(false);
    } catch (error) {
      if (!applyServerErrors(error, form.setError, FIELDS)) setFormError(apiErrorMessage(error));
    }
  });

  const describedBy = (name: (typeof FIELDS)[number]) =>
    errors[name] ? `service-${name}-error` : undefined;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{service ? 'Edit service' : 'Add service'}</DialogTitle>
          <DialogDescription>
            Customers see the name, duration and price when they book.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
          {formError ? <FormAlert message={formError} /> : null}
          <FieldGroup className="gap-5">
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="service-name">Name</FieldLabel>
              <Input
                id="service-name"
                aria-invalid={!!errors.name}
                aria-describedby={describedBy('name')}
                {...form.register('name')}
              />
              <FieldError id="service-name-error" errors={[errors.name]} />
            </Field>

            <Field data-invalid={!!errors.categoryId}>
              <FieldLabel htmlFor="service-category">Category</FieldLabel>
              <Controller
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="service-category"
                      className="min-h-11 w-full cursor-pointer"
                      aria-describedby={describedBy('categoryId')}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CATEGORY}>No category</SelectItem>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                      {/* A category an admin hid (task 9.7) stays selectable on services that use it. */}
                      {service?.categoryId &&
                      !categories.some((category) => category.id === service.categoryId) ? (
                        <SelectItem value={service.categoryId}>
                          {service.categoryName ?? 'Category'} (retired)
                        </SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError id="service-categoryId-error" errors={[errors.categoryId]} />
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field data-invalid={!!errors.durationMin}>
                <FieldLabel htmlFor="service-duration">Duration</FieldLabel>
                <Controller
                  control={form.control}
                  name="durationMin"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="service-duration"
                        className="min-h-11 w-full cursor-pointer tabular-nums"
                        aria-describedby={describedBy('durationMin')}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {DURATIONS.map((minutes) => (
                          <SelectItem key={minutes} value={String(minutes)}>
                            {formatDuration(minutes)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError id="service-durationMin-error" errors={[errors.durationMin]} />
              </Field>

              <Field data-invalid={!!errors.price}>
                <FieldLabel htmlFor="service-price">Price</FieldLabel>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                  >
                    PKR
                  </span>
                  <Input
                    id="service-price"
                    inputMode="decimal"
                    className="pl-12 tabular-nums"
                    aria-invalid={!!errors.price}
                    aria-describedby={describedBy('price')}
                    {...form.register('price')}
                  />
                </div>
                <FieldError id="service-price-error" errors={[errors.price]} />
              </Field>
            </div>

            <Field data-invalid={!!errors.description}>
              <FieldLabel htmlFor="service-description">Description (optional)</FieldLabel>
              <Textarea
                id="service-description"
                rows={3}
                maxLength={500}
                aria-invalid={!!errors.description}
                aria-describedby={describedBy('description')}
                {...form.register('description')}
              />
              <FieldError id="service-description-error" errors={[errors.description]} />
            </Field>

            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <div className="flex items-start gap-3">
                  <Switch
                    id="service-visible"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    className="mt-0.5 cursor-pointer data-[state=checked]:bg-brand"
                    aria-describedby="service-visible-hint"
                  />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="service-visible" className="cursor-pointer">
                      Visible to customers
                    </Label>
                    <FieldDescription id="service-visible-hint">
                      Hidden services stay in your list but cannot be booked.
                    </FieldDescription>
                  </div>
                </div>
              )}
            />
          </FieldGroup>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy} aria-busy={busy}>
              {busy ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {service ? 'Save changes' : 'Add service'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Confirms a delete. A service with bookings cannot be deleted (409 SERVICE_IN_USE),
 * so the dialog then offers to hide it instead.
 */
export function DeleteServiceDialog({
  service,
  onOpenChange,
}: {
  service: ServiceItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useDeleteService();
  const update = useUpdateService();
  const [inUse, setInUse] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = remove.isPending || update.isPending;

  const close = () => {
    setInUse(false);
    setError(null);
    onOpenChange(false);
  };

  async function confirm() {
    if (!service) return;
    setError(null);
    try {
      if (inUse) {
        await update.mutateAsync({ id: service.id, body: { isActive: false } });
      } else {
        await remove.mutateAsync(service.id);
      }
      close();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'SERVICE_IN_USE') {
        setInUse(true);
      } else {
        setError(apiErrorMessage(err));
      }
    }
  }

  return (
    <AlertDialog open={service !== null} onOpenChange={(open) => !open && !busy && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {inUse ? 'This service has bookings' : `Delete ${service?.name ?? 'service'}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {inUse
              ? 'Services with bookings are kept for your history. Hide it instead, so customers can no longer book it.'
              : 'This cannot be undone.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive-text">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              void confirm();
            }}
            disabled={busy}
            className={inUse ? undefined : 'bg-destructive text-white hover:bg-destructive/90'}
          >
            {busy ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : null}
            {inUse ? 'Hide instead' : 'Delete'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
