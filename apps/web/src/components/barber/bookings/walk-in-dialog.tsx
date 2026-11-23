'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2, Plus } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useIsMobile } from '@/hooks/use-mobile';
import { ApiError } from '@/lib/api';
import { apiErrorMessage } from '@/lib/form-errors';
import { formatDuration, formatPrice } from '@/lib/format';
import { useCreateWalkIn } from '@/lib/queries/barber-bookings';
import { useServices, useStaff } from '@/lib/queries/barber';
import { nextWalkInStart, walkInEnd, walkInStartsAt } from '@/lib/walk-in';

export type WalkInDefaults = { staffId?: string | null; date?: string; time?: string };

const formSchema = z.object({
  serviceIds: z.array(z.string()).min(1, 'Pick at least one service'),
  /** '' = first free barber. */
  staffId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Pick a start time'),
  walkInName: z.string().trim().max(100, 'Use at most 100 characters'),
  note: z.string().trim().max(500, 'Use at most 500 characters'),
});
type WalkInForm = z.infer<typeof formSchema>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timezone: string;
  defaults?: WalkInDefaults;
};

const TITLE = 'Add walk-in';
const DESCRIPTION = 'Block time for a customer in the shop or on the phone. No account needed.';

/** Walk-in form (spec 6.4). Dialog from 768 px, full-height bottom sheet below. */
export function WalkInDialog({ open, onOpenChange, timezone, defaults }: Props) {
  const isMobile = useIsMobile(768);
  const body = open ? (
    <WalkInBody
      timezone={timezone}
      defaults={defaults}
      onDone={() => onOpenChange(false)}
      Footer={isMobile ? SheetFooter : DialogFooter}
    />
  ) : null;

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="h-[95dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{TITLE}</SheetTitle>
            <SheetDescription>{DESCRIPTION}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">{body}</div>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{TITLE}</DialogTitle>
          <DialogDescription>{DESCRIPTION}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function WalkInBody({
  timezone,
  defaults,
  onDone,
  Footer,
}: {
  timezone: string;
  defaults: WalkInDefaults | undefined;
  onDone: () => void;
  Footer: (props: { className?: string; children: ReactNode }) => ReactNode;
}) {
  const servicesQuery = useServices();
  const staffQuery = useStaff();
  const create = useCreateWalkIn();
  const [taken, setTaken] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useMemo(() => nextWalkInStart(new Date(), timezone), [timezone]);
  const {
    register,
    control,
    handleSubmit,
    setError: setFieldError,
    setValue,
    formState: { errors },
  } = useForm<WalkInForm>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      serviceIds: [],
      staffId: defaults?.staffId ?? '',
      date: defaults?.date ?? start.date,
      time: defaults?.time ?? start.time,
      walkInName: '',
      note: '',
    },
  });
  const [serviceIds, staffId, date, time, note] = useWatch({
    control,
    name: ['serviceIds', 'staffId', 'date', 'time', 'note'],
  });

  const services = (servicesQuery.data ?? []).filter((s) => s.isActive && s.staffIds.length > 0);
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const durationMin = chosen.reduce((sum, s) => sum + s.durationMin, 0);
  const total = chosen.reduce((sum, s) => sum + s.price, 0);
  const qualified = (staffQuery.data ?? []).filter(
    (m) => m.isActive && serviceIds.every((id) => m.serviceIds.includes(id)),
  );
  // A barber who no longer offers every chosen service falls back to "First free barber".
  const staffQualifies = !staffId || !staffQuery.data || qualified.some((m) => m.id === staffId);
  useEffect(() => {
    if (!staffQualifies) setValue('staffId', '');
  }, [staffQualifies, setValue]);

  const submit = (values: WalkInForm) => {
    setTaken(false);
    setError(null);
    create.mutate(
      {
        serviceIds: values.serviceIds,
        staffId: values.staffId || null,
        startsAt: walkInStartsAt(values.date, values.time, timezone),
        ...(values.walkInName ? { walkInName: values.walkInName } : {}),
        ...(values.note ? { note: values.note } : {}),
      },
      {
        onSuccess: () => {
          toast.success('Walk-in added');
          onDone();
        },
        onError: (err) => {
          const code = err instanceof ApiError ? err.code : 'UNKNOWN_ERROR';
          if (code === 'SLOT_TAKEN') setTaken(true);
          else if (code === 'SLOT_UNAVAILABLE') setFieldError('time', { message: err.message });
          else setError(apiErrorMessage(err, 'We could not add this walk-in. Please try again.'));
        },
      },
    );
  };

  if (servicesQuery.isPending || staffQuery.isPending) {
    return (
      <div role="status" aria-label="Loading services" className="flex flex-col gap-3 py-2">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-2/3" />
      </div>
    );
  }
  if (servicesQuery.isError || staffQuery.isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Services could not be loaded.
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void servicesQuery.refetch();
              void staffQuery.refetch();
            }}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (services.length === 0) {
    return (
      <p className="py-2 text-muted-foreground">
        Add a visible service that a barber offers before adding walk-ins.
      </p>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(submit)(event)}
      className="flex flex-col gap-5"
    >
      {taken && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>
            That barber is busy then. Pick another time or barber.
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <fieldset className="flex flex-col gap-2" aria-describedby="walkin-services-error">
        <legend className="mb-2 text-sm font-medium">Services</legend>
        <Controller
          control={control}
          name="serviceIds"
          render={({ field }) => (
            <div className="flex flex-col gap-2">
              {services.map((s) => {
                const checked = field.value.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 transition-colors duration-200 hover:bg-accent has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(next) =>
                        field.onChange(
                          next ? [...field.value, s.id] : field.value.filter((id) => id !== s.id),
                        )
                      }
                    />
                    <span className="flex-1">{s.name}</span>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {formatDuration(s.durationMin)} · {formatPrice(s.price)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        />
        <FieldError id="walkin-services-error" errors={[errors.serviceIds]} />
      </fieldset>

      <Field>
        <FieldLabel htmlFor="walkin-staff">Barber</FieldLabel>
        <NativeSelect id="walkin-staff" className="h-11 w-full" {...register('staffId')}>
          <NativeSelectOption value="">First free barber</NativeSelectOption>
          {qualified.map((m) => (
            <NativeSelectOption key={m.id} value={m.id}>
              {m.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field data-invalid={!!errors.date}>
          <FieldLabel htmlFor="walkin-date">Date</FieldLabel>
          <Input
            id="walkin-date"
            type="date"
            className="h-11"
            aria-invalid={!!errors.date}
            {...register('date')}
          />
          <FieldError errors={[errors.date]} />
        </Field>
        <Field data-invalid={!!errors.time}>
          <FieldLabel htmlFor="walkin-time">Start time</FieldLabel>
          <Input
            id="walkin-time"
            type="time"
            step={300}
            className="h-11"
            aria-invalid={!!errors.time}
            aria-describedby="walkin-time-error"
            {...register('time')}
          />
          <FieldError id="walkin-time-error" errors={[errors.time]} />
        </Field>
      </div>

      <Field data-invalid={!!errors.walkInName}>
        <FieldLabel htmlFor="walkin-name">Customer name (optional)</FieldLabel>
        <Input
          id="walkin-name"
          className="h-11"
          autoComplete="off"
          placeholder="Walk-in"
          {...register('walkInName')}
        />
        <FieldError errors={[errors.walkInName]} />
      </Field>

      <Field data-invalid={!!errors.note}>
        <FieldLabel htmlFor="walkin-note">Note (optional)</FieldLabel>
        <Textarea id="walkin-note" rows={2} {...register('note')} />
        <FieldDescription className="text-right tabular-nums">{note.length} / 500</FieldDescription>
        <FieldError errors={[errors.note]} />
      </Field>

      <p aria-live="polite" className="text-sm font-medium tabular-nums">
        {chosen.length > 0 && /^\d{2}:\d{2}$/.test(time) && date
          ? `${formatDuration(durationMin)} · ${formatPrice(total)} · ends ${walkInEnd(date, time, durationMin, timezone)}`
          : 'Pick services to see the duration and price'}
      </p>

      <Footer className="px-0">
        <Button
          type="submit"
          disabled={create.isPending}
          aria-busy={create.isPending}
          className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          {create.isPending ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Plus aria-hidden="true" />
          )}
          Add walk-in
        </Button>
      </Footer>
    </form>
  );
}
