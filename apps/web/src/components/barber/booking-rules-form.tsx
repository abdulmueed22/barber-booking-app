'use client';

import type { MyShop } from '@barber/shared';
import { Loader2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { FormAlert } from '@/components/auth/form-alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { apiErrorMessage } from '@/lib/form-errors';
import { useUpdateShop } from '@/lib/queries/barber';

const NOTICE_OPTIONS = [
  { value: 0, label: 'No minimum' },
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour' },
  { value: 120, label: '2 hours' },
  { value: 240, label: '4 hours' },
  { value: 720, label: '12 hours' },
  { value: 1440, label: '24 hours' },
  { value: 2880, label: '48 hours' },
];

/** Auto-confirm, minimum notice and how far ahead customers may book (FR-BOOK-04). */
export function BookingRulesForm({ shop }: { shop: MyShop }) {
  const id = useId();
  const update = useUpdateShop();
  const [autoConfirm, setAutoConfirm] = useState(shop.autoConfirm);
  const [minNotice, setMinNotice] = useState(String(shop.minNoticeMin));
  const [daysAhead, setDaysAhead] = useState(String(shop.maxDaysAhead));
  const [daysError, setDaysError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // A notice value set elsewhere (seed data) still shows up as an option.
  const options = NOTICE_OPTIONS.some((o) => o.value === shop.minNoticeMin)
    ? NOTICE_OPTIONS
    : [...NOTICE_OPTIONS, { value: shop.minNoticeMin, label: `${shop.minNoticeMin} minutes` }];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const days = Number(daysAhead);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setDaysError('Enter a whole number of days from 1 to 365');
      document.getElementById(`${id}-days`)?.focus();
      return;
    }
    setDaysError(null);
    try {
      await update.mutateAsync({
        autoConfirm,
        minNoticeMin: Number(minNotice),
        maxDaysAhead: days,
      });
      toast.success('Booking rules saved');
    } catch (error) {
      setFormError(apiErrorMessage(error));
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
      {formError ? <FormAlert message={formError} /> : null}
      <div className="flex items-start gap-3">
        <Switch
          id={`${id}-auto`}
          checked={autoConfirm}
          onCheckedChange={setAutoConfirm}
          aria-describedby={`${id}-auto-hint`}
          className="mt-0.5 cursor-pointer data-[state=checked]:bg-brand"
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-auto`} className="cursor-pointer">
            Confirm bookings automatically
          </Label>
          <FieldDescription id={`${id}-auto-hint`}>
            When off, each new booking waits for you to confirm it.
          </FieldDescription>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${id}-notice`}>Minimum notice</FieldLabel>
          <Select value={minNotice} onValueChange={setMinNotice}>
            <SelectTrigger id={`${id}-notice`} className="min-h-11 w-full cursor-pointer">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={String(option.value)}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>How soon before a slot customers can still book it.</FieldDescription>
        </Field>

        <Field data-invalid={!!daysError}>
          <FieldLabel htmlFor={`${id}-days`}>Book up to (days ahead)</FieldLabel>
          <Input
            id={`${id}-days`}
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            value={daysAhead}
            onChange={(event) => setDaysAhead(event.target.value)}
            aria-invalid={!!daysError}
            aria-describedby={daysError ? `${id}-days-error` : undefined}
            className="tabular-nums"
          />
          {daysError ? <FieldError id={`${id}-days-error`}>{daysError}</FieldError> : null}
        </Field>
      </div>

      <Button
        type="submit"
        className="w-fit"
        disabled={update.isPending}
        aria-busy={update.isPending}
      >
        {update.isPending ? (
          <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        ) : null}
        Save booking rules
      </Button>
    </form>
  );
}
