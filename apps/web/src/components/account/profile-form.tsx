'use client';

import { personNameSchema, type AuthUser } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormAlert } from '@/components/auth/form-alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { apiErrorMessage, applyServerErrors } from '@/lib/form-errors';
import { useUpdateProfile } from '@/lib/queries/auth';

/** The phone input is text; empty means "no phone" (sent as null). */
const formSchema = z.object({
  name: personNameSchema,
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9]{10,15}$/.test(v.replace(/[\s-]/g, '')), {
      message: 'Enter a valid phone number',
    }),
});
type Values = z.infer<typeof formSchema>;
const FIELDS = ['name', 'phone'] as const;

/** Name and phone of the signed-in customer or barber (task 11.7). Email is shown read-only. */
export function ProfileForm({ user }: { user: AuthUser }) {
  const update = useUpdateProfile();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: { name: user.name, phone: user.phone ?? '' },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const { user: saved } = await update.mutateAsync({
        name: values.name,
        phone: values.phone === '' ? null : values.phone,
      });
      form.reset({ name: saved.name, phone: saved.phone ?? '' });
      toast.success('Profile saved');
    } catch (error) {
      if (!applyServerErrors(error, form.setError, FIELDS)) setFormError(apiErrorMessage(error));
    }
  });

  const describedBy = (name: keyof Values, hint = false) =>
    [hint ? `${name}-hint` : null, errors[name] ? `${name}-error` : null]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
      {formError ? <FormAlert message={formError} /> : null}
      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="profile-name">Full name</FieldLabel>
          <Input
            id="profile-name"
            autoComplete="name"
            className="h-11 text-base"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
            {...form.register('name')}
          />
          <FieldError id="name-error" errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.phone}>
          <FieldLabel htmlFor="profile-phone">Phone</FieldLabel>
          <Input
            id="profile-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="h-11 text-base"
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy('phone', true)}
            {...form.register('phone')}
          />
          <FieldDescription id="phone-hint">
            Shops use it to reach you about a booking. Leave empty to remove it.
          </FieldDescription>
          <FieldError id="phone-error" errors={[errors.phone]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="profile-email">Email</FieldLabel>
          <Input
            id="profile-email"
            value={user.email}
            readOnly
            aria-describedby="email-hint"
            className="h-11 bg-muted text-base text-muted-foreground"
          />
          <FieldDescription id="email-hint">Contact support to change your email.</FieldDescription>
        </Field>
      </FieldGroup>
      <Button
        type="submit"
        className="h-11 w-full cursor-pointer sm:w-fit"
        disabled={update.isPending || !isDirty}
        aria-busy={update.isPending}
      >
        {update.isPending ? (
          <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        ) : null}
        Save changes
      </Button>
    </form>
  );
}
