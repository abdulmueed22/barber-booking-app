'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { BookingSummary } from '@barber/shared';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/booking-format';
import { useCancelBooking } from '@/lib/queries/bookings';

/** Same rule as the API's `cancelBookingSchema`, with an always-present string for the textarea. */
const formSchema = z.object({ reason: z.string().trim().max(500, 'Use at most 500 characters') });
type CancelForm = z.infer<typeof formSchema>;

type Props = {
  booking: BookingSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** "Cancel this booking?" with an optional reason. Keep booking has the initial focus (spec 5.6). */
export function CancelBookingDialog({ booking, open, onOpenChange }: Props) {
  const cancel = useCancelBooking();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CancelForm>({ resolver: zodResolver(formSchema), defaultValues: { reason: '' } });

  const close = (next: boolean) => {
    if (!next) {
      reset();
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = (values: CancelForm) => {
    setError(null);
    cancel.mutate(
      { id: booking.id, ...(values.reason ? { reason: values.reason } : {}) },
      {
        onSuccess: () => {
          toast.success('Booking cancelled');
          close(false);
        },
        onError: (err) => {
          const code = err instanceof ApiError ? err.code : 'UNKNOWN_ERROR';
          setError(
            code === 'CHANGE_WINDOW_CLOSED' || code === 'INVALID_BOOKING_STATUS'
              ? err.message
              : 'We could not cancel this booking. Please try again.',
          );
        },
      },
    );
  };

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent>
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(submit)(event)}
          className="flex flex-col gap-4"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
            <AlertDialogDescription>
              {booking.shop.name}, {formatDateTime(booking.startsAt, booking.shop.timezone)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={!!errors.reason}>
            <FieldLabel htmlFor="cancel-reason">Reason (optional)</FieldLabel>
            <Textarea
              id="cancel-reason"
              rows={3}
              aria-invalid={!!errors.reason}
              aria-describedby="cancel-reason-error"
              {...register('reason')}
            />
            <FieldError id="cancel-reason-error" errors={[errors.reason]} />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus className="h-11 cursor-pointer">
              Keep booking
            </AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={cancel.isPending}
              className="h-11 cursor-pointer"
            >
              {cancel.isPending && (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              )}
              Cancel booking
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
