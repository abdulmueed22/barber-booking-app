'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { bookingNoteSchema } from '@barber/shared';
import { CircleCheck, Clock, ShieldCheck } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';

export const CONFIRM_FORM_ID = 'booking-confirm-form';

const noteFormSchema = z.object({ note: bookingNoteSchema });
type NoteForm = z.infer<typeof noteFormSchema>;

type Props = {
  autoConfirm: boolean;
  /** Read-only summary of the booking (services, barber, time, total). */
  summary: React.ReactNode;
  onConfirm: (note: string) => void;
};

/** Step 4: review, optional note, policy and the confirm form (submitted by the flow's action button). */
export function ConfirmStep({ autoConfirm, summary, onConfirm }: Props) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<NoteForm>({ resolver: zodResolver(noteFormSchema), defaultValues: { note: '' } });
  const length = useWatch({ control, name: 'note' })?.length ?? 0;

  return (
    <form
      id={CONFIRM_FORM_ID}
      noValidate
      onSubmit={(event) => void handleSubmit((values) => onConfirm(values.note))(event)}
      className="flex flex-col gap-6"
    >
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm">{summary}</div>

      <Field data-invalid={!!errors.note}>
        <FieldLabel htmlFor="booking-note">Note for the barber (optional)</FieldLabel>
        <Textarea
          id="booking-note"
          rows={3}
          maxLength={520}
          placeholder="For example: skin fade, keep the length on top"
          aria-invalid={!!errors.note}
          aria-describedby="booking-note-count booking-note-error"
          {...register('note')}
        />
        <FieldDescription id="booking-note-count" className="tabular-nums">
          {length}/500
        </FieldDescription>
        <FieldError id="booking-note-error" errors={[errors.note]} />
      </Field>

      <ul className="flex flex-col gap-2 text-sm">
        <li className="flex items-start gap-2">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-text" />
          Free cancellation until 2 hours before your appointment.
        </li>
        <li className="flex items-start gap-2">
          {autoConfirm ? (
            <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-text" />
          ) : (
            <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-text" />
          )}
          {autoConfirm
            ? 'Confirmed instantly.'
            : "The shop confirms your request. You'll see it in My bookings."}
        </li>
      </ul>
    </form>
  );
}
