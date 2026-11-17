'use client';

import { AlertCircle } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';

/**
 * Form-level error. Announced with role="alert" and focused when it appears or changes,
 * so keyboard and screen reader users land on it after a failed submit.
 */
export function FormAlert({ message, children }: { message: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, [message]);

  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      variant="destructive"
      className="border-destructive/40 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <AlertCircle aria-hidden="true" />
      <AlertDescription>
        <p>{message}</p>
        {children}
      </AlertDescription>
    </Alert>
  );
}
