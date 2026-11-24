import type { AdminBookingList, AdminBookingListQuery } from '@barber/shared';
import type { Db } from '../../../db/client';
import { listBookings } from './repository';

/** Admin bookings list (task 9.6). Read-only. */
export function createAdminBookingService({ db }: { db: Db }) {
  async function list(q: AdminBookingListQuery): Promise<AdminBookingList> {
    const { rows, total } = await listBookings(db, q);
    return { data: rows, meta: { page: q.page, limit: q.limit, total } };
  }
  return { list };
}
