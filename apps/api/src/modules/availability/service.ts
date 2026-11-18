import type {
  CreateTimeOffBody,
  PutShopHoursBody,
  ShopHoursDay,
  TimeOffItem,
  TimeOffQuery,
} from '@barber/shared';
import { addDays } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import type { Db } from '../../db/client';
import { AppError } from '../../lib/errors';
import { assertOwned, getOwnShop, lockShop } from '../shops/ownership';
import { listHours } from '../shops/repository';
import * as repo from './repository';
import { timeOffConflicts } from './time-off';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_START_DAYS = 365;

const invalid = (field: string, message: string) =>
  new AppError(400, 'VALIDATION_ERROR', message, {
    formErrors: [],
    fieldErrors: { [field]: [message] },
  });

/** Shop-local midnight of a `YYYY-MM-DD` date, as a UTC instant. */
const localMidnight = (date: string, timezone: string) =>
  fromZonedTime(`${date}T00:00:00`, timezone);

export function createAvailabilityService({ db }: { db: Db }) {
  async function getHours(userId: string): Promise<ShopHoursDay[]> {
    const shop = await getOwnShop(db, userId);
    return listHours(db, shop.id);
  }

  async function putHours(userId: string, body: PutShopHoursBody): Promise<ShopHoursDay[]> {
    const shop = await getOwnShop(db, userId);
    await repo.upsertHours(db, shop.id, body.hours);
    return listHours(db, shop.id);
  }

  async function listTimeOff(userId: string, query: TimeOffQuery): Promise<TimeOffItem[]> {
    const shop = await getOwnShop(db, userId);
    const from = query.from ? localMidnight(query.from, shop.timezone) : new Date();
    const to = query.to ? addDays(localMidnight(query.to, shop.timezone), 1) : undefined;
    return repo.listTimeOff(db, shop.id, from, to);
  }

  async function createTimeOff(
    userId: string,
    body: CreateTimeOffBody,
  ): Promise<{ timeOff: TimeOffItem; overlappingBookings: number }> {
    const shop = await getOwnShop(db, userId);
    const entry = {
      staffId: body.staffId,
      startsAt: new Date(body.startsAt),
      endsAt: new Date(body.endsAt),
    };
    const now = Date.now();
    if (entry.endsAt.getTime() <= now) throw invalid('endsAt', 'Time off must end in the future');
    if (entry.startsAt.getTime() > now + MAX_START_DAYS * DAY_MS) {
      throw invalid('startsAt', 'Time off must start within a year');
    }
    if (entry.staffId) {
      assertOwned(
        await repo.staffRows(db, [entry.staffId]),
        [entry.staffId],
        shop.id,
        'Staff member',
      );
    }

    const id = await db.transaction(async (tx) => {
      await lockShop(tx, shop.id);
      const candidates = await repo.listOverlappingTimeOff(tx, shop.id, entry);
      const conflict = candidates.find((other) =>
        timeOffConflicts(
          { staffId: entry.staffId, start: entry.startsAt, end: entry.endsAt },
          other,
        ),
      );
      if (conflict) {
        throw new AppError(409, 'TIME_OFF_OVERLAP', 'This overlaps time off you already added', {
          conflictId: conflict.id,
        });
      }
      return repo.insertTimeOff(tx, { shopId: shop.id, ...entry, reason: body.reason });
    });

    const [timeOff, overlappingBookings] = await Promise.all([
      repo.findTimeOffItem(db, id),
      repo.countOverlappingBookings(db, shop.id, entry),
    ]);
    return { timeOff: timeOff!, overlappingBookings };
  }

  async function deleteTimeOff(userId: string, id: string): Promise<void> {
    const shop = await getOwnShop(db, userId);
    const row = await repo.timeOffOwner(db, id);
    assertOwned(row ? [row] : [], [id], shop.id, 'Time off');
    await repo.deleteTimeOff(db, id);
  }

  return { getHours, putHours, listTimeOff, createTimeOff, deleteTimeOff };
}

export type AvailabilityService = ReturnType<typeof createAvailabilityService>;
