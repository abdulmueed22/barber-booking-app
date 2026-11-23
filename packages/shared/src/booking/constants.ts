/** Booking rules shared by the API and the web app (Phase 5, ARCHITECTURE §8). */

/** Slot starts are generated every 15 minutes from the opening time (FR-BOOK-02). */
export const SLOT_STEP_MIN = 15;

/** FR-BOOK-06: customers can cancel or reschedule until 2 hours before the start. */
export const CUSTOMER_CHANGE_CUTOFF_MIN = 120;

export const MAX_SERVICES_PER_BOOKING = 10;

/** Active (pending/confirmed) future bookings one customer may hold at once (spec 5 §6 Q4). */
export const MAX_UPCOMING_BOOKINGS = 10;

/** How far `nextAvailableDate` looks ahead when a day has no slots. */
export const NEXT_AVAILABLE_SEARCH_DAYS = 14;

/** Why a day has no slots. Only set when the slot list is empty. */
export const SLOTS_DAY_REASONS = [
  'past_date',
  'too_far',
  'closed',
  'time_off',
  'fully_booked',
] as const;
export type SlotsDayReason = (typeof SLOTS_DAY_REASONS)[number];

/** Barber booking management (Phase 6). */

/** Status changes and walk-ins one barber may send per minute. */
export const BARBER_ACTIONS_RATE_LIMIT = 60;

/** Default page size of `GET /barber/bookings`. */
export const BARBER_BOOKINGS_PAGE_LIMIT = 20;

/** Safety cap for one calendar range (at most 7 days). */
export const CALENDAR_MAX_BOOKINGS = 500;

/** Walk-in start minutes must be a multiple of 5. */
export const WALK_IN_STEP_MIN = 5;

/** A walk-in may start up to 30 minutes in the past (the customer is already in the chair). */
export const WALK_IN_BACKDATE_MIN = 30;

export const BARBER_CANCEL_REASON_MIN = 3;

/** What a barber can do to a booking. `barberActions()` in the API decides which apply. */
export const BARBER_BOOKING_ACTIONS = ['confirm', 'complete', 'no_show', 'cancel'] as const;
export type BarberBookingAction = (typeof BARBER_BOOKING_ACTIONS)[number];
