import {
  addDaysIso,
  MAX_SERVICES_PER_BOOKING,
  weekdayOf,
  type BookingSummary,
  type PublicShop,
} from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';

/** URL state of the booking flow `/book/[shopSlug]` (spec 5.4). Pure helpers, unit-tested. */

export type FlowStep = 1 | 2 | 3 | 4;
export const FLOW_STEPS: readonly { step: FlowStep; label: string }[] = [
  { step: 1, label: 'Services' },
  { step: 2, label: 'Barber' },
  { step: 3, label: 'Date & time' },
  { step: 4, label: 'Confirm' },
];

export type FlowState = {
  serviceIds: string[];
  /** A staff id, or 'any'. */
  staff: string;
  /** Shop-local `YYYY-MM-DD`, or null before a date is picked. */
  date: string | null;
  step: FlowStep;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Staff who offer every selected service. */
export function eligibleStaff(shop: PublicShop, serviceIds: readonly string[]) {
  return shop.staff.filter((s) => serviceIds.every((id) => s.serviceIds.includes(id)));
}

/** The staff to send to the API: a single eligible staff is picked for the customer (step 2 skipped). */
export function effectiveStaffId(shop: PublicShop, state: Pick<FlowState, 'serviceIds' | 'staff'>) {
  const eligible = eligibleStaff(shop, state.serviceIds);
  if (eligible.length === 1) return eligible[0]!.id;
  return state.staff === 'any' ? null : state.staff;
}

export function lastBookableDate(shop: PublicShop, today: string): string {
  return addDaysIso(today, shop.bookingRules.maxDaysAhead);
}

/**
 * Reads `?services=a,b&staff=<id|any>&date=YYYY-MM-DD&step=1..4`. Unknown services are dropped
 * (`dropped: true` shows a notice); a staff who no longer qualifies falls back to "any"; a date outside
 * the bookable window is cleared; the step is capped at what the selections allow.
 */
export function parseFlowParams(
  params: URLSearchParams,
  shop: PublicShop,
  today: string,
): { state: FlowState; dropped: boolean } {
  const known = new Set(shop.services.map((s) => s.id));
  const requested = [...new Set((params.get('services') ?? '').split(',').filter(Boolean))];
  const serviceIds = requested.filter((id) => known.has(id)).slice(0, MAX_SERVICES_PER_BOOKING);
  const dropped = serviceIds.length < requested.length;

  const staffParam = params.get('staff') ?? 'any';
  const staff = eligibleStaff(shop, serviceIds).some((s) => s.id === staffParam)
    ? staffParam
    : 'any';

  const dateParam = params.get('date');
  const date =
    dateParam &&
    ISO_DATE.test(dateParam) &&
    dateParam >= today &&
    dateParam <= lastBookableDate(shop, today)
      ? dateParam
      : null;

  const asked = Number(params.get('step') ?? '1');
  let step: FlowStep =
    asked >= 1 && asked <= 4 && Number.isInteger(asked) ? (asked as FlowStep) : 1;
  if (dropped || serviceIds.length === 0) step = 1;
  else if (eligibleStaff(shop, serviceIds).length === 0) step = 1;
  // Step 4 needs a chosen slot, which is never in the URL: the flow shows step 3 until one is picked.
  return { state: { serviceIds, staff, date, step }, dropped };
}

export function flowHref(slug: string, state: FlowState): string {
  const params = new URLSearchParams();
  if (state.serviceIds.length > 0) params.set('services', state.serviceIds.join(','));
  if (state.staff !== 'any') params.set('staff', state.staff);
  if (state.date) params.set('date', state.date);
  params.set('step', String(state.step));
  return `/book/${slug}?${params.toString()}`;
}

/** "Book again" (5.7): same services, same barber suggested, straight to date and time. */
export function bookAgainHref(
  booking: Pick<BookingSummary, 'shop' | 'services' | 'staff'>,
): string {
  const params = new URLSearchParams({
    services: booking.services.map((s) => s.serviceId).join(','),
    staff: booking.staff.id,
    step: '3',
  });
  return `/book/${booking.shop.slug}?${params.toString()}`;
}

export type StripDay = { date: string; weekday: number; closed: boolean };

/**
 * Days for the date strip: today … today + maxDaysAhead. A day is closed when its weekday is closed
 * or a shop closure covers the whole opening window.
 */
export function dateStripDays(shop: PublicShop, today: string): StripDay[] {
  const last = lastBookableDate(shop, today);
  const days: StripDay[] = [];
  for (let date = today; date <= last; date = addDaysIso(date, 1)) {
    const weekday = weekdayOf(date);
    const hours = shop.hours.find((h) => h.weekday === weekday);
    let closed = !hours || hours.isClosed || !hours.opensAt || !hours.closesAt;
    if (!closed && hours?.opensAt && hours.closesAt) {
      const open = fromZonedTime(`${date}T${hours.opensAt}:00`, shop.timezone).getTime();
      const close = fromZonedTime(`${date}T${hours.closesAt}:00`, shop.timezone).getTime();
      closed = shop.closures.some(
        (c) => Date.parse(c.startsAt) <= open && Date.parse(c.endsAt) >= close,
      );
    }
    days.push({ date, weekday, closed });
  }
  return days;
}

/** Morning before 12:00, afternoon 12:00–16:59, evening from 17:00 (shop-local hour). */
export function partOfDay(hour: number): 'Morning' | 'Afternoon' | 'Evening' {
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  return 'Evening';
}
