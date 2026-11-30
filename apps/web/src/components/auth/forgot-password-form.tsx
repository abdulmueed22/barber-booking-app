'use client';

import { forgotPasswordSchema, type ForgotPasswordBody } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormAlert } from '@/components/auth/form-alert';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyServerErrors, authErrorMessage } from '@/lib/form-errors';
import { useForgotPassword } from '@/lib/queries/auth';

const linkClass =
  'cursor-pointer rounded-sm font-medium text-brand underline-offset-4 transition-colors duration-200 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none';

export function ForgotPasswordForm() {
  const forgot = useForgotPassword();
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<z.input<typeof forgotPasswordSchema>, unknown, ForgotPasswordBody>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: { email: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((body) => {
    if (forgot.isPending) return;
    setFormError(null);
    forgot.mutate(body, {
      onSuccess: ({ message }) => setSentMessage(message),
      onError: (error) => {
        if (!applyServerErrors(error, form.setError, ['email'])) {
          setFormError(authErrorMessage(error));
        }
      },
    });
  });

  if (sentMessage) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <MailCheck aria-hidden="true" className="size-10 text-success-text" />
        <p>{sentMessage}</p>
        {process.env.NODE_ENV === 'development' && (
          <p className="text-sm text-muted-foreground">Dev: the link is in the API log.</p>
        )}
        <Link href="/login" className={linkClass}>
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-6">
      {formError && <FormAlert message={formError} />}

      <Field data-invalid={!!errors.email}>
        <FieldLabel htmlFor="email">Email</FieldLabel>
        <Input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'email-error' : undefined}
          {...form.register('email')}
        />
        <FieldError id="email-error" errors={[errors.email]} />
      </Field>

      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={forgot.isPending}
        aria-busy={forgot.isPending}
      >
        {forgot.isPending && (
          <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        )}
        {forgot.isPending ? 'Sending…' : 'Send reset link'}
      </Button>

      <p className="text-center text-muted-foreground">
        Remembered it?{' '}
        <Link href="/login" className={linkClass}>
          Log in
        </Link>
      </p>
    </form>
  );
}
