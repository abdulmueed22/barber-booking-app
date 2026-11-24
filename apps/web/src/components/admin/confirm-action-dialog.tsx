'use client';

import { Loader2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';

export type ReasonField = { label: string; hint: string; min: number; max: number };

/** API message for an admin action error, with a generic fallback. */
export function actionErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

/**
 * Confirm step for every admin action (task 9.1). With `reason`, a reason of `min`–`max` characters is required.
 * `onConfirm` resolves → the dialog closes and shows `successMessage`; it rejects → the API message is shown in a
 * toast and the dialog stays open. Cancel has the initial focus; Radix returns focus to the trigger on close.
 */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  reason,
  successMessage,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  reason?: ReasonField;
  successMessage: string;
  onConfirm: (reason: string | undefined) => Promise<unknown>;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const close = (next: boolean) => {
    if (pending) return;
    if (!next) {
      setText('');
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = async () => {
    let value: string | undefined;
    if (reason) {
      value = text.trim();
      if (value.length < reason.min) {
        setError(`Use at least ${reason.min} characters`);
        return;
      }
      if (value.length > reason.max) {
        setError(`Use at most ${reason.max} characters`);
        return;
      }
    }
    setError(null);
    setPending(true);
    try {
      await onConfirm(value);
      toast.success(successMessage);
      setText('');
      onOpenChange(false);
    } catch (err) {
      toast.error(actionErrorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          {reason ? (
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor={`${id}-reason`}>{reason.label}</FieldLabel>
              <Textarea
                id={`${id}-reason`}
                rows={3}
                value={text}
                maxLength={reason.max + 50}
                onChange={(e) => setText(e.target.value)}
                aria-invalid={!!error}
                aria-describedby={`${id}-help ${id}-error`}
              />
              <FieldDescription id={`${id}-help`} className="flex justify-between gap-2">
                <span>{reason.hint}</span>
                <span className="tabular-nums">
                  {text.trim().length} / {reason.max}
                </span>
              </FieldDescription>
              <FieldError id={`${id}-error`} errors={error ? [{ message: error }] : []} />
            </Field>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus disabled={pending} className="h-11 cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              disabled={pending}
              className="h-11 cursor-pointer"
            >
              {pending ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
