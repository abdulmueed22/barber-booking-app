'use client';

import { REVIEW_REPLY_MAX, REVIEW_REPLY_MIN } from '@barber/shared';
import { Loader2 } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';

type Props = {
  initial?: string;
  pending: boolean;
  submitLabel: string;
  onSubmit: (reply: string) => void;
  onCancel: () => void;
};

/** Inline public reply form under a review (spec 7.3). Checks the same length rules as the API. */
export function ReplyForm({ initial = '', pending, submitLabel, onSubmit, onCancel }: Props) {
  const id = useId();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const used = value.length;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const reply = value.trim();
    if (reply.length < REVIEW_REPLY_MIN) {
      setError(`Write at least ${REVIEW_REPLY_MIN} characters`);
      return;
    }
    if (reply.length > REVIEW_REPLY_MAX) {
      setError(`Keep it under ${REVIEW_REPLY_MAX} characters`);
      return;
    }
    setError(null);
    onSubmit(reply);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor={`${id}-reply`}>Your public reply</FieldLabel>
        <Textarea
          id={`${id}-reply`}
          rows={3}
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={!!error}
          aria-describedby={`${id}-help ${id}-count ${id}-error`}
        />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <FieldDescription id={`${id}-help`}>
            Customers and visitors see this under the review.
          </FieldDescription>
          <span id={`${id}-count`} className="text-sm text-muted-foreground tabular-nums">
            {used} / {REVIEW_REPLY_MAX}
          </span>
        </div>
        <FieldError id={`${id}-error`} errors={error ? [{ message: error }] : []} />
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="h-11 cursor-pointer" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={pending}
          className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          {pending && (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          )}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
