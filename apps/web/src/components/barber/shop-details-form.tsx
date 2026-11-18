'use client';

import {
  createShopSchema,
  type CreateShopBody,
  type CreateShopInput,
  type MyShop,
} from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { FormAlert } from '@/components/auth/form-alert';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { apiErrorMessage, applyServerErrors } from '@/lib/form-errors';
import { useCreateShop, useUpdateShop } from '@/lib/queries/barber';

const FIELDS = ['name', 'description', 'phone'] as const;
const DESCRIPTION_MAX = 2000;

type Props = {
  /** Null before the shop exists: submitting creates it. */
  shop: MyShop | null;
  onSaved?: (shop: MyShop) => void;
  /** Renders the submit area; gets `busy` so it can show a spinner. */
  actions: (busy: boolean) => ReactNode;
};

/** Name, description and phone. Creates the shop the first time (wizard step 1), then updates it. */
export function ShopDetailsForm({ shop, onSaved, actions }: Props) {
  const create = useCreateShop();
  const update = useUpdateShop();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CreateShopInput, unknown, CreateShopBody>({
    resolver: zodResolver(createShopSchema),
    mode: 'onTouched',
    defaultValues: {
      name: shop?.name ?? '',
      description: shop?.description ?? '',
      phone: shop?.phone ?? '',
    },
  });
  const { errors } = form.formState;
  const description = useWatch({ control: form.control, name: 'description' }) ?? '';
  const busy = create.isPending || update.isPending;

  const onSubmit = form.handleSubmit(async (body) => {
    setFormError(null);
    try {
      const saved = shop
        ? await update.mutateAsync({
            name: body.name,
            phone: body.phone,
            description: body.description ? body.description : null,
          })
        : await create.mutateAsync(body);
      form.reset({
        name: saved.name,
        description: saved.description ?? '',
        phone: saved.phone ?? '',
      });
      onSaved?.(saved);
    } catch (error) {
      if (!applyServerErrors(error, form.setError, FIELDS)) setFormError(apiErrorMessage(error));
    }
  });

  const describedBy = (name: (typeof FIELDS)[number], hint = false) =>
    [hint ? `shop-${name}-hint` : null, errors[name] ? `shop-${name}-error` : null]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-6">
      {formError ? <FormAlert message={formError} /> : null}
      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="shop-name">Shop name</FieldLabel>
          <Input
            id="shop-name"
            autoComplete="organization"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
            {...form.register('name')}
          />
          <FieldError id="shop-name-error" errors={[errors.name]} />
        </Field>

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="shop-description">Description (optional)</FieldLabel>
          <Textarea
            id="shop-description"
            rows={4}
            maxLength={DESCRIPTION_MAX}
            aria-invalid={!!errors.description}
            aria-describedby={describedBy('description', true)}
            {...form.register('description')}
          />
          <FieldDescription id="shop-description-hint" className="flex justify-between gap-4">
            <span>What makes your shop special? Styles, experience, atmosphere.</span>
            <span className="shrink-0 tabular-nums" aria-live="polite">
              {description.length}/{DESCRIPTION_MAX}
            </span>
          </FieldDescription>
          <FieldError id="shop-description-error" errors={[errors.description]} />
        </Field>

        <Field data-invalid={!!errors.phone}>
          <FieldLabel htmlFor="shop-phone">Shop phone</FieldLabel>
          <Input
            id="shop-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy('phone', true)}
            {...form.register('phone')}
          />
          <FieldDescription id="shop-phone-hint">
            Customers call this number. e.g. 0300 1234567
          </FieldDescription>
          <FieldError id="shop-phone-error" errors={[errors.phone]} />
        </Field>
      </FieldGroup>
      {actions(busy)}
    </form>
  );
}
