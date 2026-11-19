'use client';

import { dateInZone, type BookingSummary, type Slot } from '@barber/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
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
import { useIsMobile } from '@/hooks/use-mobile';
import { ApiError } from '@/lib/api';
import { dateStripDays, eligibleStaff } from '@/lib/booking-flow';
import { formatDateTime } from '@/lib/booking-format';
import { useBookableShop, useRescheduleBooking, useRescheduleSlots } from '@/lib/queries/bookings';
import { SlotPicker } from './slot-picker';

type Props = {
  booking: BookingSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Move a booking to another time (and optionally another barber). Dialog from 768 px, sheet below. */
export function RescheduleDialog({ booking, open, onOpenChange }: Props) {
  const isMobile = useIsMobile(768);
  const title = 'Reschedule booking';
  const description = `Currently: ${formatDateTime(booking.startsAt, booking.shop.timezone)}`;

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="max-h-[95dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            {open && (
              <RescheduleBody
                booking={booking}
                onDone={() => onOpenChange(false)}
                Footer={SheetFooter}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <RescheduleBody
            booking={booking}
            onDone={() => onOpenChange(false)}
            Footer={DialogFooter}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RescheduleBody({
  booking,
  onDone,
  Footer,
}: {
  booking: BookingSummary;
  onDone: () => void;
  Footer: typeof DialogFooter;
}) {
  const queryClient = useQueryClient();
  const shopQuery = useBookableShop(booking.shop.slug);
  const tz = booking.shop.timezone;
  const [staff, setStaff] = useState(booking.staff.id);
  const [date, setDate] = useState<string | null>(() => dateInZone(new Date(booking.startsAt), tz));
  const [picked, setPicked] = useState<{ key: string; slot: Slot } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slotHeadingRef = useRef<HTMLHeadingElement>(null);

  const shop = shopQuery.data;
  const days = useMemo(
    () => (shop ? dateStripDays(shop, dateInZone(new Date(), tz)) : []),
    [shop, tz],
  );
  const serviceIds = booking.services.map((s) => s.serviceId);
  const staffOptions = shop ? eligibleStaff(shop, serviceIds) : [];
  // A barber who no longer offers these services falls back to "any".
  const chosen =
    !shop || staff === 'any' || staffOptions.some((s) => s.id === staff) ? staff : 'any';
  const staffId = chosen === 'any' ? null : chosen;
  const slots = useRescheduleSlots(booking.id, shop ? date : null, staffId);
  const move = useRescheduleBooking();

  const key = `${date}|${chosen}`;
  const slot = picked?.key === key ? picked.slot : null;

  if (shopQuery.isPending) {
    return (
      <div role="status" aria-label="Loading times" className="flex flex-col gap-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (shopQuery.isError || !shop) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription>
          This shop is not taking bookings right now, so the booking can&apos;t be moved.
        </AlertDescription>
      </Alert>
    );
  }

  const confirm = () => {
    if (!slot) return;
    setError(null);
    move.mutate(
      { id: booking.id, startsAt: slot.start, staffId },
      {
        onSuccess: (moved) => {
          toast.success(
            moved.status === 'pending'
              ? `Booking moved to ${formatDateTime(moved.startsAt, tz)}. It waits for the shop to confirm.`
              : `Booking moved to ${formatDateTime(moved.startsAt, tz)}`,
          );
          onDone();
        },
        onError: (err) => {
          const code = err instanceof ApiError ? err.code : 'UNKNOWN_ERROR';
          if (code === 'SLOT_TAKEN' || code === 'SLOT_UNAVAILABLE') {
            toast.error('Just taken, pick another slot');
            setPicked(null);
            void slots.refetch();
            requestAnimationFrame(() => slotHeadingRef.current?.focus());
          } else if (code === 'CHANGE_WINDOW_CLOSED' || code === 'INVALID_BOOKING_STATUS') {
            setError(err.message);
            void queryClient.invalidateQueries({ queryKey: ['bookings'] });
          } else if (err instanceof ApiError && err.status < 500) {
            setError(err.message);
          } else {
            setError('We could not move this booking. Please try again.');
          }
        },
      },
    );
  };

  return (
    // min-w-0: the dialog is a grid, and grid items would otherwise grow to the date strip's width.
    <div className="flex min-w-0 flex-col gap-5">
      {error && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="reschedule-staff">Barber</Label>
        <NativeSelect
          id="reschedule-staff"
          value={chosen}
          onChange={(event) => setStaff(event.target.value)}
          className="h-11"
        >
          {staffOptions.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {s.id === booking.staff.id ? `${s.name} (current)` : s.name}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="any">Any available barber</NativeSelectOption>
        </NativeSelect>
      </div>
      <SlotPicker
        days={days}
        date={date}
        onDate={setDate}
        timezone={tz}
        query={slots}
        selected={slot?.start ?? null}
        onSelect={(value) => setPicked({ key, slot: value })}
        headingRef={slotHeadingRef}
      />
      <Footer>
        <Button
          type="button"
          onClick={confirm}
          disabled={!slot || move.isPending}
          className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          {move.isPending && (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          )}
          Confirm new time
        </Button>
      </Footer>
    </div>
  );
}
