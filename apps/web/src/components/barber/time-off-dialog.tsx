'use client';

import type { StaffMember } from '@barber/shared';
import { Loader2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { FormAlert } from '@/components/auth/form-alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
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
import { ApiError } from '@/lib/api';
import { apiErrorMessage } from '@/lib/form-errors';
import { useCreateTimeOff } from '@/lib/queries/barber';
import { allDayRange, shopLocalToIso, shopToday } from '@/lib/time-off';

const WHOLE_SHOP = 'shop';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: readonly StaffMember[];
  timezone: string;
};

/** Add time off for the whole shop or one barber. Dates and times are in the shop's time zone. */
export function TimeOffDialog({ open, onOpenChange, staff, timezone }: Props) {
  const id = useId();
  const create = useCreateTimeOff();
  const today = shopToday(timezone);
  const [scope, setScope] = useState(WHOLE_SHOP);
  const [allDay, setAllDay] = useState(true);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('14:00');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Range problems belong to the end field, not only a top alert (Phase 3 review, task 11.3).
  const [rangeError, setRangeError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setRangeError(null);
    if (!startDate || !endDate || (!allDay && (!startTime || !endTime))) {
      setRangeError('Fill in the start and end.');
      return;
    }
    const range = allDay
      ? allDayRange(startDate, endDate, timezone)
      : {
          startsAt: shopLocalToIso(startDate, startTime, timezone),
          endsAt: shopLocalToIso(endDate, endTime, timezone),
        };
    if (Date.parse(range.endsAt) <= Date.parse(range.startsAt)) {
      setRangeError('The end must be after the start.');
      return;
    }
    try {
      const result = await create.mutateAsync({
        staffId: scope === WHOLE_SHOP ? null : scope,
        ...range,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success('Time off added');
      if (result.overlappingBookings > 0) {
        const n = result.overlappingBookings;
        toast.warning(
          `You have ${n} ${n === 1 ? 'booking' : 'bookings'} in this period. Manage them from Bookings.`,
        );
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TIME_OFF_OVERLAP') {
        setError(
          'This overlaps time off you already added. Change the dates or delete the other entry.',
        );
      } else {
        setError(apiErrorMessage(err));
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add time off</DialogTitle>
          <DialogDescription>
            Customers cannot book during time off. Times are in your shop&apos;s time zone.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
          {error ? <FormAlert message={error} /> : null}

          <Field>
            <FieldLabel htmlFor={`${id}-scope`}>Who is away</FieldLabel>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger id={`${id}-scope`} className="min-h-11 w-full cursor-pointer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={WHOLE_SHOP}>Whole shop (closed)</SelectItem>
                {staff.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <div className="flex min-h-11 items-center gap-3">
            <Switch
              id={`${id}-allday`}
              checked={allDay}
              onCheckedChange={setAllDay}
              className="cursor-pointer data-[state=checked]:bg-brand"
            />
            <Label htmlFor={`${id}-allday`} className="cursor-pointer">
              All day
            </Label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${id}-start-date`}>
                {allDay ? 'First day' : 'Start date'}
              </FieldLabel>
              <Input
                id={`${id}-start-date`}
                type="date"
                min={today}
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  if (event.target.value > endDate) setEndDate(event.target.value);
                }}
              />
            </Field>
            {allDay ? null : (
              <Field>
                <FieldLabel htmlFor={`${id}-start-time`}>Start time</FieldLabel>
                <Input
                  id={`${id}-start-time`}
                  type="time"
                  step={300}
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor={`${id}-end-date`}>{allDay ? 'Last day' : 'End date'}</FieldLabel>
              <Input
                id={`${id}-end-date`}
                type="date"
                min={startDate || today}
                value={endDate}
                aria-invalid={allDay && rangeError ? true : undefined}
                aria-describedby={allDay && rangeError ? `${id}-range-error` : undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
              {allDay && rangeError ? (
                <p id={`${id}-range-error`} role="alert" className="text-sm text-destructive-text">
                  {rangeError}
                </p>
              ) : null}
            </Field>
            {allDay ? null : (
              <Field>
                <FieldLabel htmlFor={`${id}-end-time`}>End time</FieldLabel>
                <Input
                  id={`${id}-end-time`}
                  type="time"
                  step={300}
                  value={endTime}
                  aria-invalid={rangeError ? true : undefined}
                  aria-describedby={rangeError ? `${id}-range-error` : undefined}
                  onChange={(event) => setEndTime(event.target.value)}
                />
                {rangeError ? (
                  <p
                    id={`${id}-range-error`}
                    role="alert"
                    className="text-sm text-destructive-text"
                  >
                    {rangeError}
                  </p>
                ) : null}
              </Field>
            )}
          </div>

          <Field>
            <FieldLabel htmlFor={`${id}-reason`}>Reason (optional)</FieldLabel>
            <Input
              id={`${id}-reason`}
              maxLength={200}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <FieldDescription>Only you see this. e.g. Eid holiday</FieldDescription>
          </Field>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={create.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending} aria-busy={create.isPending}>
              {create.isPending ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              Add time off
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
