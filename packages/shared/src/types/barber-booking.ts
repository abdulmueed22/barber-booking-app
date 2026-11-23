import type { BarberBookingAction } from '../booking/constants';
import type { BookingActor, BookingStatus, ShopStatus } from '../enums';
import type { CalendarView } from '../schemas/barber-booking';
import type { BookingServiceLine } from './booking';

/** Response types of the barber booking routes (Phase 6). Times are ISO UTC strings. */

export type BarberBookingCustomer = { name: string; phone: string | null; email: string };

export type BarberBooking = {
  id: string;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  totalPrice: number;
  staff: { id: string; name: string };
  services: BookingServiceLine[];
  /** Null for a walk-in. */
  customer: BarberBookingCustomer | null;
  isWalkIn: boolean;
  walkInName: string | null;
  note: string | null;
  cancelReason: string | null;
  cancelledBy: BookingActor | null;
  cancelledAt: string | null;
  createdAt: string;
  /** What the barber may do now, computed by the API per request. */
  actions: BarberBookingAction[];
};

export type BarberCalendarDay = {
  date: string;
  isClosed: boolean;
  opensAt: string | null;
  closesAt: string | null;
};

export type BarberCalendarStaff = {
  id: string;
  name: string;
  photoUrl: string | null;
  isActive: boolean;
};

export type BarberCalendarTimeOff = {
  id: string;
  staffId: string | null;
  startsAt: string;
  endsAt: string;
  reason: string | null;
};

export type BarberCalendar = {
  timezone: string;
  view: CalendarView;
  /** Shop-local dates, both inclusive. */
  from: string;
  to: string;
  days: BarberCalendarDay[];
  staff: BarberCalendarStaff[];
  timeOff: BarberCalendarTimeOff[];
  /** Every status, sorted by start then staff name. */
  bookings: BarberBooking[];
};

export type BarberDashboard = {
  timezone: string;
  today: string;
  shopStatus: ShopStatus;
  todayBookings: BarberBooking[];
  nextCustomer: BarberBooking | null;
  counts: { today: number; pendingRequests: number; thisWeek: number };
  rating: { average: number; count: number };
};
