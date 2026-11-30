'use client';

import { loginSchema, type LoginBody, type LoginInput } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormAlert } from '@/components/auth/form-alert';
import { GOOGLE_ERRORS, GoogleSignIn } from '@/components/auth/google-button';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { postAuthTarget, safeNext } from '@/lib/auth-routes';
import { applyServerErrors, authErrorMessage } from '@/lib/form-errors';
import { useLogin } from '@/lib/queries/auth';

const linkClass =
  'cursor-pointer rounded-sm font-medium text-brand underline-offset-4 transition-colors duration-200 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const login = useLogin();
  // Task 11.6: a refused Google sign-in comes back as ?error=…
  const [formError, setFormError] = useState<string | null>(
    () => GOOGLE_ERRORS[searchParams.get('error') ?? ''] ?? null,
  );
  const [navigating, setNavigating] = useState(false);

  const form = useForm<LoginInput, unknown, LoginBody>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  });
  const { errors } = form.formState;
  const busy = login.isPending || navigating;

  const onSubmit = form.handleSubmit((body) => {
    if (busy) return;
    setFormError(null);
    login.mutate(body, {
      onSuccess: ({ user }) => {
        setNavigating(true);
        router.replace(postAuthTarget(next, user.role));
        router.refresh();
      },
      onError: (error) => {
        if (!applyServerErrors(error, form.setError, ['email', 'password'])) {
          setFormError(authErrorMessage(error));
        }
      },
    });
  });

  const safe = safeNext(next);
  const registerHref = safe ? `/register?next=${encodeURIComponent(safe)}` : '/register';

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-6">
      {formError && <FormAlert message={formError} />}
      <GoogleSignIn next={next} />

      <FieldGroup className="gap-5">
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

        <Field data-invalid={!!errors.password}>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Link href="/forgot-password" className={`${linkClass} text-sm`}>
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...form.register('password')}
          />
          <FieldError id="password-error" errors={[errors.password]} />
        </Field>
      </FieldGroup>

      <Button type="submit" size="lg" className="w-full" disabled={busy} aria-busy={busy}>
        {busy && <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
        {busy ? 'Logging in…' : 'Log in'}
      </Button>

      <p className="text-center text-muted-foreground">
        New here?{' '}
        <Link href={registerHref} className={linkClass}>
          Create an account
        </Link>
      </p>
    </form>
  );
}
