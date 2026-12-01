'use client';

import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { useMe, useResendVerification, useVerifyEmail } from '@/lib/queries/auth';

type Phase = 'verifying' | 'success' | 'invalid';

/**
 * `/verify-email?token=` (task 2.6). POSTs the token once on mount, so link scanners and prefetch, which
 * only GET the page, cannot use it up. A second click on a used link still shows success when `me` is verified.
 */
export function VerifyEmailView() {
  const token = useSearchParams().get('token');
  const me = useMe();
  const verify = useVerifyEmail();
  const resend = useResendVerification();
  const [phase, setPhase] = useState<Phase>(token ? 'verifying' : 'invalid');
  const sent = useRef(false);

  const { mutate } = verify;
  useEffect(() => {
    // React StrictMode runs effects twice in development; the token must be sent only once.
    if (!token || sent.current) return;
    sent.current = true;
    mutate(
      { token },
      {
        onSuccess: () => setPhase('success'),
        onError: () => setPhase('invalid'),
      },
    );
  }, [token, mutate]);

  const user = me.data ?? null;
  const shown: Phase = phase === 'invalid' && user?.emailVerified ? 'success' : phase;

  if (shown === 'verifying') {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-6 text-center">
        <Loader2
          aria-hidden="true"
          className="size-8 animate-spin text-brand motion-reduce:animate-none"
        />
        <p className="text-muted-foreground">Verifying your email…</p>
      </div>
    );
  }

  if (shown === 'success') {
    const home = user?.role === 'barber' ? '/barber' : '/shops';
    return (
      <div role="status" className="flex flex-col items-center gap-4 py-2 text-center">
        <CheckCircle2 aria-hidden="true" className="size-12 text-success-text" />
        <p className="font-heading text-xl font-semibold">Email verified</p>
        <p className="text-muted-foreground">You can now book appointments.</p>
        <Button asChild size="lg" className="w-full">
          <Link href={home}>{user?.role === 'barber' ? 'Go to dashboard' : 'Find a barber'}</Link>
        </Button>
      </div>
    );
  }

  const onResend = () => {
    resend.mutate(undefined, {
      onSuccess: ({ message }) => toast.success(message),
      onError: (error) =>
        toast.error(
          error instanceof ApiError && error.status === 429
            ? error.message
            : 'Could not send a new link. Try again.',
        ),
    });
  };

  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-2 text-center">
      <XCircle aria-hidden="true" className="size-12 text-destructive-text" />
      <p className="font-heading text-xl font-semibold">This link is invalid or has expired</p>
      {user ? (
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={onResend}
          disabled={resend.isPending || resend.isSuccess}
          aria-busy={resend.isPending}
        >
          {resend.isPending && (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          )}
          {resend.isSuccess ? 'Sent. Check your inbox' : 'Send a new link'}
        </Button>
      ) : (
        <Button asChild size="lg" className="w-full">
          <Link href="/login?next=/verify-email">Log in to get a new link</Link>
        </Button>
      )}
    </div>
  );
}
