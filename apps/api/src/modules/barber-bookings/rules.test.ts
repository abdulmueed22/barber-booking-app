import {
  BARBER_BOOKING_ACTIONS,
  BOOKING_STATUSES,
  type BarberBookingAction,
  type BookingStatus,
} from '@barber/shared';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../lib/errors';
import { assertBarberAction, barberActions } from './rules';

const START = new Date('2030-01-07T08:00:00Z');
const BEFORE = new Date('2030-01-07T07:00:00Z');
const AFTER = new Date('2030-01-07T08:30:00Z');

const codeOf = (fn: () => void): string | null => {
  try {
    fn();
    return null;
  } catch (error) {
    return error instanceof AppError ? error.code : 'not-app-error';
  }
};

const subject = (status: BookingStatus) => ({ status, startsAt: START });

describe('barberActions', () => {
  it('pending before start allows confirm and cancel', () => {
    expect(barberActions(subject('pending'), BEFORE)).toEqual(['confirm', 'cancel']);
  });

  it('pending after start still allows confirm and cancel', () => {
    expect(barberActions(subject('pending'), AFTER)).toEqual(['confirm', 'cancel']);
  });

  it('confirmed before start allows cancel only', () => {
    expect(barberActions(subject('confirmed'), BEFORE)).toEqual(['cancel']);
  });

  it('confirmed after start allows complete and no_show', () => {
    expect(barberActions(subject('confirmed'), AFTER)).toEqual(['complete', 'no_show']);
  });

  it('confirmed exactly at the start counts as started', () => {
    expect(barberActions(subject('confirmed'), START)).toEqual(['complete', 'no_show']);
  });

  it('final statuses have no actions', () => {
    for (const status of ['completed', 'cancelled', 'no_show'] as const) {
      expect(barberActions(subject(status), BEFORE)).toEqual([]);
      expect(barberActions(subject(status), AFTER)).toEqual([]);
    }
  });
});

describe('assertBarberAction', () => {
  it('throws BOOKING_NOT_STARTED for complete and no_show before start', () => {
    expect(codeOf(() => assertBarberAction(subject('confirmed'), 'complete', BEFORE))).toBe(
      'BOOKING_NOT_STARTED',
    );
    expect(codeOf(() => assertBarberAction(subject('confirmed'), 'no_show', BEFORE))).toBe(
      'BOOKING_NOT_STARTED',
    );
  });

  it('throws CHANGE_WINDOW_CLOSED for cancelling a started confirmed booking', () => {
    expect(codeOf(() => assertBarberAction(subject('confirmed'), 'cancel', AFTER))).toBe(
      'CHANGE_WINDOW_CLOSED',
    );
  });

  it('throws INVALID_BOOKING_STATUS before checking time', () => {
    // pending → completed is not a transition, even though the time rule would pass.
    expect(codeOf(() => assertBarberAction(subject('pending'), 'complete', BEFORE))).toBe(
      'INVALID_BOOKING_STATUS',
    );
    expect(codeOf(() => assertBarberAction(subject('completed'), 'cancel', BEFORE))).toBe(
      'INVALID_BOOKING_STATUS',
    );
  });

  it('puts the current status in the error details', () => {
    try {
      assertBarberAction(subject('cancelled'), 'confirm', BEFORE);
      expect.unreachable();
    } catch (error) {
      expect((error as AppError).details).toEqual({ status: 'cancelled' });
    }
  });

  it('agrees with barberActions for every status, action and time', () => {
    for (const status of BOOKING_STATUSES) {
      for (const now of [BEFORE, AFTER]) {
        const allowed = barberActions(subject(status), now);
        for (const action of BARBER_BOOKING_ACTIONS as readonly BarberBookingAction[]) {
          const error = codeOf(() => assertBarberAction(subject(status), action, now));
          expect({ status, action, now, ok: error === null }).toEqual({
            status,
            action,
            now,
            ok: allowed.includes(action),
          });
        }
      }
    }
  });
});
