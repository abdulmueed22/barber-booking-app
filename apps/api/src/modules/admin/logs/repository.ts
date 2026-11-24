import {
  ADMIN_ACTION_LABELS,
  adminTargetHref,
  type AdminAction,
  type AdminLogEntry,
  type AdminLogListQuery,
  type AdminTargetType,
} from '@barber/shared';
import { and, desc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '../../../db/client';
import { adminLogs, users } from '../../../db/schema';
import { platformDayStart } from '../time';

export type LogFilters = Partial<
  Pick<AdminLogListQuery, 'adminId' | 'action' | 'targetType' | 'targetId' | 'from' | 'to'>
>;

function whereOf(f: LogFilters): SQL | undefined {
  return and(
    f.adminId ? eq(adminLogs.adminId, f.adminId) : undefined,
    f.action ? eq(adminLogs.action, f.action) : undefined,
    f.targetType ? eq(adminLogs.targetType, f.targetType) : undefined,
    f.targetId ? eq(adminLogs.targetId, f.targetId) : undefined,
    f.from ? gte(adminLogs.createdAt, platformDayStart(f.from)) : undefined,
    f.to ? lt(adminLogs.createdAt, platformDayStart(f.to, 1)) : undefined,
  );
}

/** Admin log rows, newest first (task 9.8). The shop and user detail pages pass a target (tasks 9.2, 9.3). */
export async function listLogs(
  db: DbOrTx,
  filters: LogFilters,
  page: { page: number; limit: number },
): Promise<{ rows: AdminLogEntry[]; total: number }> {
  const where = whereOf(filters);
  const [rows, [count]] = await Promise.all([
    db
      .select({
        id: adminLogs.id,
        action: adminLogs.action,
        targetType: adminLogs.targetType,
        targetId: adminLogs.targetId,
        details: adminLogs.details,
        createdAt: adminLogs.createdAt,
        adminId: users.id,
        adminName: users.name,
        adminEmail: users.email,
      })
      .from(adminLogs)
      .innerJoin(users, eq(users.id, adminLogs.adminId))
      .where(where)
      .orderBy(desc(adminLogs.createdAt), desc(adminLogs.id))
      .limit(page.limit)
      .offset((page.page - 1) * page.limit),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(adminLogs)
      .where(where),
  ]);
  return {
    total: Number(count?.n ?? 0),
    rows: rows.map((r) => {
      const { label, ...details } = r.details;
      const action = r.action as AdminAction;
      return {
        id: r.id,
        action,
        actionLabel: ADMIN_ACTION_LABELS[action] ?? r.action,
        targetType: r.targetType as AdminTargetType,
        targetId: r.targetId,
        label: typeof label === 'string' ? label : '',
        details,
        createdAt: r.createdAt.toISOString(),
        admin: { id: r.adminId, name: r.adminName, email: r.adminEmail },
        targetHref: adminTargetHref(r.targetType, r.targetId),
      };
    }),
  };
}

/** The last 20 actions on one target, for the shop and user detail pages. */
export async function historyOf(
  db: DbOrTx,
  targetType: AdminTargetType,
  targetId: string,
): Promise<AdminLogEntry[]> {
  return (await listLogs(db, { targetType, targetId }, { page: 1, limit: 20 })).rows;
}
