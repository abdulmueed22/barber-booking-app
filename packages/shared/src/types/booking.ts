import type { SlotsDayReason } from '../booking/constants';
import type { BookingActor, BookingStatus } from '../enums';

/** Response types of the slots and booking routes (Phase 5). Times are ISO UTC strings. */

export type Slot = { start: string; end: string; staffIds: string[] };

export type SlotsResponse = {
  date: string;
  timezone: string;
  durationMin: number;
  slots: Slot[];
  /** Set only when `slots` is empty. */
  reason: SlotsDayReason | null;
  /** Set only when `slots` is empty: the first later date with a slot, within 14 days. */
  nextAvailableDate: string | null;
};

export type BookingServiceLine = {
  serviceId: string;
  name: string;
  price: number;
  durationMin: number;
};

export type BookingShop = {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  city: string | null;
  area: string | null;
  timezone: string;
};

export type BookingSummary = {
  id: string;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  totalPrice: number;
  shop: BookingShop;
  staff: { id: string; name: string };
  services: BookingServiceLine[];
  /** Computed by the API at request time (2-hour rule, active status). */
  canCancel: boolean;
  canReschedule: boolean;
};

export type BookingDetail = Omit<BookingSummary, 'shop'> & {
  shop: BookingShop & {
    address: string | null;
    phone: string | null;
    lat: number | null;
    lng: number | null;
  };
  note: string | null;
  cancelReason: string | null;
  cancelledBy: BookingActor | null;
  cancelledAt: string | null;
  createdAt: string;
};

/** Booking rules the booking flow needs before any slot request (`PublicShop.bookingRules`). */
export type BookingRules = { minNoticeMin: number; maxDaysAhead: number; autoConfirm: boolean };
