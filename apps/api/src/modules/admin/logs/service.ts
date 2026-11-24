import type { AdminLogList, AdminLogListQuery } from '@barber/shared';
import type { Db } from '../../../db/client';
import { listLogs } from './repository';

/** Activity log viewer (task 9.8). Read-only: no route changes or deletes log rows. */
export function createAdminLogService({ db }: { db: Db }) {
  async function list(q: AdminLogListQuery): Promise<AdminLogList> {
    const { page, limit, ...filters } = q;
    const { rows, total } = await listLogs(db, filters, { page, limit });
    return { data: rows, meta: { page, limit, total } };
  }
  return { list };
}
