'use client';

import { dateInZone, sumServices, type PublicShop, type Slot } from '@barber/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, ChevronUp, Info, Loader2, SearchX, Store } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { VerifyEmailBanner } from '@/components/auth/verify-email-banner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { StickyBarMarker } from '@/components/chat/sticky-bar-marker';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import {
  dateStripDays,
  effectiveStaffId,
  eligibleStaff,
  flowHref,
  parseFlowParams,
  type FlowState,
  type FlowStep,
} from '@/lib/booking-flow';
import { formatDuration, formatPlace, formatPrice } from '@/lib/format';
import { meQueryKey, useMe } from '@/lib/queries/auth';
import { bookingKeys, useBookableShop, useCreateBooking, useSlots } from '@/lib/queries/bookings';
import { BookingStepper } from './booking-stepper';
import { BookingSummary } from './booking-summary';
import { CONFIRM_FORM_ID, ConfirmStep } from './confirm-step';
import { ServiceStep } from './service-step';
import { SlotPicker } from './slot-picker';
import { StaffStep } from './staff-step';

const STEP_HEADINGS: Record<FlowStep, string> = {
  1: 'Choose services',
  2: 'Choose a barber',
  3: 'Pick a date and time',
  4: 'Review and confirm',
};

/** Loading state of the flow (also used by `loading.tsx`). */
export function BookingFlowSkeleton() {
  return (
    <div role="status" aria-label="Loading booking" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-14 w-full" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

function StateCard({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-14 text-center">
      {icon}
      <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}

/** `/book/[shopSlug]`: four steps, state in the URL (spec 5.4). */
export function BookingFlow({ slug }: { slug: string }) {
  const shop = useBookableShop(slug);

  if (shop.isPending) return <BookingFlowSkeleton />;

  if (shop.isError) {
    if (shop.error instanceof ApiError && shop.error.status === 404) {
      return (
        <StateCard
          icon={<SearchX aria-hidden="true" className="size-10 text-muted-foreground" />}
          title="Shop not found"
        >
          <p className="text-muted-foreground">This shop is not available for booking.</p>
          <Button asChild variant="outline" className="h-11">
            <Link href="/shops">Find a barber</Link>
          </Button>
        </StateCard>
      );
    }
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load this shop.</AlertTitle>
        <AlertDescription>
          <Button
            variant="outline"
            className="mt-2 h-11 cursor-pointer"
            onClick={() => void shop.refetch()}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (shop.data.services.length === 0) {
    return (
      <StateCard
        icon={<Store aria-hidden="true" className="size-10 text-muted-foreground" />}
        title={shop.data.name}
      >
        <p className="text-muted-foreground">This shop is not taking online bookings yet.</p>
        <Button asChild variant="outline" className="h-11">
          <Link href={`/shops/${shop.data.slug}`}>Back to shop</Link>
        </Button>
      </StateCard>
    );
  }

  return <Flow shop={shop.data} />;
}

function Flow({ shop }: { shop: PublicShop }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const today = useMemo(() => dateInZone(new Date(), shop.timezone), [shop.timezone]);
  const days = useMemo(() => dateStripDays(shop, today), [shop, today]);
  const { state, dropped } = useMemo(
    () => parseFlowParams(new URLSearchParams(searchParams.toString()), shop, today),
    [searchParams, shop, today],
  );

  const [picked, setPicked] = useState<{ key: string; slot: Slot } | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [takenMessage, setTakenMessage] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const slotHeadingRef = useRef<HTMLHeadingElement>(null);

  const eligible = eligibleStaff(shop, state.serviceIds);
  const skipStaff = eligible.length === 1;
  const staffId = effectiveStaffId(shop, state);
  const date = state.date ?? days.find((d) => !d.closed)?.date ?? null;
  // A slot belongs to one day, barber and service set; any change makes it stale.
  const slotKey = `${date}|${staffId ?? 'any'}|${state.serviceIds.join(',')}`;
  const slot = picked?.key === slotKey ? picked.slot : null;
  const setSlot = (value: Slot | null) => setPicked(value ? { key: slotKey, slot: value } : null);

  // Step 4 needs a slot (never in the URL); step 2 is skipped when one barber qualifies.
  let step: FlowStep = state.step;
  if (step === 2 && skipStaff) step = 3;
  if (step === 4 && !slot) step = 3;

  const chosen = shop.services.filter((s) => state.serviceIds.includes(s.id));
  const { totalPrice, durationMin } = sumServices(chosen);
  const staffName = staffId ? (shop.staff.find((s) => s.id === staffId)?.name ?? null) : null;
  const staffLabel = state.serviceIds.length === 0 ? null : (staffName ?? 'Any available barber');

  const slots = useSlots({
    shopId: shop.id,
    date,
    serviceIds: state.serviceIds,
    staffId,
    enabled: step >= 3,
  });
  const create = useCreateBooking();
  const me = useMe();

  // Focus the heading on every step change, so keyboard and screen reader users land on the new step.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const announcement =
    takenMessage ||
    (step === 3 && slots.isFetching
      ? 'Loading times'
      : step === 3 && slots.data
        ? `${slots.data.slots.length} free times`
        : '');

  const go = (next: Partial<FlowState>, mode: 'push' | 'replace') => {
    setInlineError(null);
    setTakenMessage('');
    const href = flowHref(shop.slug, { ...state, date, ...next });
    if (mode === 'push') router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  };

  const toggleService = (id: string, checked: boolean) => {
    const serviceIds = checked
      ? [...state.serviceIds, id]
      : state.serviceIds.filter((serviceId) => serviceId !== id);
    const stillEligible = eligibleStaff(shop, serviceIds).some((s) => s.id === state.staff);
    go({ serviceIds, staff: stillEligible ? state.staff : 'any' }, 'replace');
  };

  // Task 2.6: booking needs a verified email. Unknown (`me` not loaded) does not block; the API checks again.
  const unverified = me.data?.emailVerified === false;
  const canContinue =
    (step === 1 && state.serviceIds.length > 0 && eligible.length > 0) ||
    step === 2 ||
    (step === 3 && slot !== null) ||
    (step === 4 && !unverified);

  const next = () => {
    if (step === 1) go({ step: skipStaff ? 3 : 2 }, 'push');
    else if (step === 2) go({ step: 3 }, 'push');
    else if (step === 3) go({ step: 4 }, 'push');
  };

  const confirm = (note: string) => {
    if (!slot || !date) return;
    create.mutate(
      {
        shopId: shop.id,
        serviceIds: state.serviceIds,
        // null = any available barber: the API tries each free barber in turn.
        staffId,
        startsAt: slot.start,
        ...(note ? { note } : {}),
      },
      {
        onSuccess: (booking) => router.replace(`/book/success/${booking.id}`),
        onError: (error) => {
          const code = error instanceof ApiError ? error.code : 'UNKNOWN_ERROR';
          if (code === 'SLOT_TAKEN' || code === 'SLOT_UNAVAILABLE') {
            toast.error('Just taken, pick another slot');
            setSlot(null);
            void queryClient.invalidateQueries({ queryKey: ['bookings', 'slots', shop.id] });
            go({ step: 3 }, 'push');
            setTakenMessage('That time was just taken. Pick another time.');
            requestAnimationFrame(() => slotHeadingRef.current?.focus());
          } else if (code === 'SERVICE_UNAVAILABLE' || code === 'STAFF_UNAVAILABLE') {
            void queryClient.invalidateQueries({ queryKey: bookingKeys.shop(shop.slug) });
            go({ step: code === 'SERVICE_UNAVAILABLE' ? 1 : 2 }, 'push');
            setInlineError(
              code === 'SERVICE_UNAVAILABLE'
                ? 'A service you picked is no longer available. Please check your services.'
                : 'This barber can no longer do these services. Pick another barber.',
            );
          } else if (code === 'EMAIL_NOT_VERIFIED') {
            // Refreshing `me` shows the verify banner with its resend button instead of a generic error.
            setInlineError(null);
            void queryClient.invalidateQueries({ queryKey: meQueryKey });
          } else if (code === 'BOOKING_OVERLAP' || code === 'BOOKING_LIMIT') {
            setInlineError(error.message);
          } else {
            setInlineError('We could not create your booking. Please try again.');
          }
        },
      },
    );
  };

  const summary = (
    <BookingSummary
      services={chosen}
      staffLabel={staffLabel}
      start={slot?.start ?? null}
      timezone={shop.timezone}
      totalPrice={totalPrice}
      durationMin={durationMin}
    />
  );

  const actionLabel = step === 4 ? 'Confirm booking' : 'Continue';

  return (
    <div className="flex flex-col gap-6 pb-28 lg:pb-0">
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <header className="flex flex-col gap-1">
        <Link
          href={`/shops/${shop.slug}`}
          className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to shop
        </Link>
        <p className="font-heading text-2xl font-semibold sm:text-3xl">{shop.name}</p>
        {formatPlace(shop.area, shop.city) && (
          <p className="text-muted-foreground">{formatPlace(shop.area, shop.city)}</p>
        )}
      </header>

      <BookingStepper
        current={step}
        doneLabels={staffName ? { 2: staffName } : {}}
        onJump={(target) => go({ step: target === 2 && skipStaff ? 1 : target }, 'push')}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="step-heading" className="flex max-w-2xl min-w-0 flex-col gap-5">
          <h1
            id="step-heading"
            ref={headingRef}
            tabIndex={-1}
            className="font-heading text-xl font-semibold focus-visible:outline-none sm:text-2xl"
          >
            {STEP_HEADINGS[step]}
          </h1>

          {dropped && step === 1 && (
            <Alert>
              <Info aria-hidden="true" />
              <AlertDescription>
                Some services from your last visit are no longer offered.
              </AlertDescription>
            </Alert>
          )}
          {inlineError && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertDescription>
                {inlineError}{' '}
                {step === 4 && (
                  <Link
                    href="/account/bookings"
                    className="font-medium underline underline-offset-4"
                  >
                    My bookings
                  </Link>
                )}
              </AlertDescription>
            </Alert>
          )}
          {step === 1 && state.serviceIds.length > 0 && eligible.length === 0 && (
            <Alert>
              <Info aria-hidden="true" />
              <AlertDescription>
                No barber offers all of these services together. Remove one to continue.
              </AlertDescription>
            </Alert>
          )}

          {step === 1 && (
            <ServiceStep
              services={shop.services}
              selected={state.serviceIds}
              onToggle={toggleService}
            />
          )}
          {step === 2 && (
            <StaffStep
              staff={eligible}
              value={state.staff}
              onChange={(staff) => go({ staff }, 'replace')}
            />
          )}
          {step === 3 && (
            <SlotPicker
              days={days}
              date={date}
              onDate={(value) => go({ date: value }, 'replace')}
              timezone={shop.timezone}
              query={slots}
              selected={slot?.start ?? null}
              onSelect={setSlot}
              headingRef={slotHeadingRef}
            />
          )}
          {step === 4 && <VerifyEmailBanner variant="inline" />}
          {step === 4 && (
            <ConfirmStep
              autoConfirm={shop.bookingRules.autoConfirm}
              summary={summary}
              onConfirm={confirm}
            />
          )}

          {/* One action bar: fixed at the bottom on phones, inline under the step from 1024 px. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card shadow-md lg:static lg:border-0 lg:bg-transparent lg:shadow-none">
            <StickyBarMarker />
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-0 lg:pt-2 lg:pb-0">
              <Sheet open={summaryOpen} onOpenChange={setSummaryOpen}>
                <SheetTrigger asChild>
                  <button
                    type="button"
                    className="flex min-h-11 cursor-pointer flex-col items-start rounded-lg px-1 text-left focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none lg:hidden"
                  >
                    <span className="font-semibold tabular-nums">{formatPrice(totalPrice)}</span>
                    <span className="flex items-center gap-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      {durationMin > 0 ? formatDuration(durationMin) : 'No services yet'} · Summary
                      <ChevronUp aria-hidden="true" className="size-3" />
                    </span>
                  </button>
                </SheetTrigger>
                <SheetContent side="bottom" className="rounded-t-xl">
                  <SheetHeader>
                    <SheetTitle>Booking summary</SheetTitle>
                  </SheetHeader>
                  <div className="px-4 pb-6">{summary}</div>
                </SheetContent>
              </Sheet>
              <span className="hidden lg:block" />
              <Button
                type={step === 4 ? 'submit' : 'button'}
                form={step === 4 ? CONFIRM_FORM_ID : undefined}
                onClick={step === 4 ? undefined : next}
                disabled={!canContinue || create.isPending}
                className="h-11 min-w-36 cursor-pointer bg-brand px-6 text-base font-semibold text-brand-foreground hover:bg-brand/90"
              >
                {create.isPending && (
                  <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                )}
                {create.isPending ? 'Booking…' : actionLabel}
              </Button>
            </div>
          </div>
        </section>

        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-xl border border-border bg-card p-5 shadow-sm">
            <h2 className="mb-4 font-heading text-lg font-semibold">Your booking</h2>
            {summary}
          </div>
        </aside>
      </div>
    </div>
  );
}
