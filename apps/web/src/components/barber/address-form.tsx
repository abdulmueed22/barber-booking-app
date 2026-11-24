'use client';

import type { MyShop } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { FormAlert } from '@/components/auth/form-alert';
import { LocationPicker } from '@/components/map/location-picker';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { apiErrorMessage, applyServerErrors } from '@/lib/form-errors';
import { useCities, useUpdateShop } from '@/lib/queries/barber';

const PIN_MESSAGE = "Set your shop's location on the map";

/** The address step needs every field the submit check needs, so the shop can go live later. */
const addressFormSchema = z.object({
  address: z
    .string()
    .trim()
    .min(5, 'Enter the street address (at least 5 characters)')
    .max(300, 'Use at most 300 characters'),
  area: z.string().trim().max(80, 'Use at most 80 characters'),
  city: z.string().trim().min(2, 'Enter the city').max(80, 'Use at most 80 characters'),
  location: z
    .object({ lat: z.number(), lng: z.number() })
    .nullable()
    .refine((v) => v !== null, {
      message: PIN_MESSAGE,
    }),
});

type AddressInput = z.input<typeof addressFormSchema>;
type AddressValues = z.output<typeof addressFormSchema>;
const FIELDS = ['address', 'area', 'city'] as const;

type Props = {
  shop: MyShop;
  onSaved?: (shop: MyShop) => void;
  actions: (busy: boolean) => ReactNode;
};

/** Street address, area, city and the map pin (task 3.3). Saves with PATCH /barber/shop. */
export function AddressForm({ shop, onSaved, actions }: Props) {
  const update = useUpdateShop();
  const [formError, setFormError] = useState<string | null>(null);
  const cities = useCities();
  const form = useForm<AddressInput, unknown, AddressValues>({
    resolver: zodResolver(addressFormSchema),
    mode: 'onTouched',
    defaultValues: {
      address: shop.address ?? '',
      area: shop.area ?? '',
      city: shop.city ?? '',
      location: shop.lat !== null && shop.lng !== null ? { lat: shop.lat, lng: shop.lng } : null,
    },
  });
  const { errors } = form.formState;
  const [address, area, city] = useWatch({
    control: form.control,
    name: ['address', 'area', 'city'],
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = await update.mutateAsync({
        address: values.address,
        area: values.area ? values.area : null,
        city: values.city,
        lat: values.location.lat,
        lng: values.location.lng,
      });
      onSaved?.(saved);
    } catch (error) {
      if (!applyServerErrors(error, form.setError, FIELDS)) setFormError(apiErrorMessage(error));
    }
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-6">
      {formError ? <FormAlert message={formError} /> : null}
      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.address}>
          <FieldLabel htmlFor="shop-address">Street address</FieldLabel>
          <Input
            id="shop-address"
            autoComplete="street-address"
            aria-invalid={!!errors.address}
            aria-describedby={errors.address ? 'shop-address-error' : undefined}
            {...form.register('address')}
          />
          <FieldError id="shop-address-error" errors={[errors.address]} />
        </Field>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field data-invalid={!!errors.area}>
            <FieldLabel htmlFor="shop-area">Area (optional)</FieldLabel>
            <Input
              id="shop-area"
              placeholder="e.g. Gulberg"
              aria-invalid={!!errors.area}
              aria-describedby={errors.area ? 'shop-area-error' : undefined}
              {...form.register('area')}
            />
            <FieldError id="shop-area-error" errors={[errors.area]} />
          </Field>
          <Field data-invalid={!!errors.city}>
            <FieldLabel htmlFor="shop-city">City</FieldLabel>
            <Input
              id="shop-city"
              autoComplete="address-level2"
              aria-invalid={!!errors.city}
              aria-describedby={errors.city ? 'shop-city-error' : undefined}
              list="shop-city-options"
              {...form.register('city')}
            />
            {/* Suggestions from the admin city list (task 9.7); any city can still be typed. */}
            <datalist id="shop-city-options">
              {cities.data?.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            <FieldError id="shop-city-error" errors={[errors.city]} />
          </Field>
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-sm font-medium">Location on the map</legend>
          <Controller
            control={form.control}
            name="location"
            render={({ field, fieldState }) => (
              <LocationPicker
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  if (fieldState.error) void form.trigger('location');
                }}
                address={address}
                area={area}
                city={city}
                error={fieldState.error?.message}
              />
            )}
          />
        </fieldset>
      </FieldGroup>
      {actions(update.isPending)}
    </form>
  );
}
