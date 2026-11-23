'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { barberCancelSchema, type BarberCancelInput } from '@barber/shared';
import { useForm, useWatch } from 'react-hook-form';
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

/**
 * Barber cancel with a required reason (FR-BOOK-06). The customer sees the reason.
 * Keep booking has the initial focus. The action itself runs optimistically in the caller.
 */
export function BarberCancelDialog({
  open,
  onOpenChange,
  description,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  description: string;
  onConfirm: (reason: string) => void;
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BarberCancelInput>({
    resolver: zodResolver(barberCancelSchema),
    defaultValues: { reason: '' },
  });
  const reason = useWatch({ control, name: 'reason' });

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent>
        <form
          noValidate
          onSubmit={(event) =>
            void handleSubmit((values) => {
              onConfirm(values.reason.trim());
              reset();
            })(event)
          }
          className="flex flex-col gap-4"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <Field data-invalid={!!errors.reason}>
            <FieldLabel htmlFor="barber-cancel-reason">Reason</FieldLabel>
            <Textarea
              id="barber-cancel-reason"
              rows={3}
              aria-invalid={!!errors.reason}
              aria-describedby="barber-cancel-reason-help barber-cancel-reason-error"
              {...register('reason')}
            />
            <FieldDescription id="barber-cancel-reason-help" className="flex justify-between gap-2">
              <span>The customer sees this reason.</span>
              <span className="tabular-nums">{reason.length} / 500</span>
            </FieldDescription>
            <FieldError id="barber-cancel-reason-error" errors={[errors.reason]} />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus className="h-11 cursor-pointer">
              Keep booking
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" className="h-11 cursor-pointer">
              Cancel booking
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
