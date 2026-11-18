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
