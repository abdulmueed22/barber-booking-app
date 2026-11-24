import type { AdminAction, AdminTargetType } from '@barber/shared';
import type { DbTx } from '../../db/client';
import { adminLogs } from '../../db/schema';

const LABEL_MAX = 200;

export type AdminLogInput = {
  adminId: string;
  action: AdminAction;
  targetType: AdminTargetType;
  targetId: string | null;
  /** Snapshot shown in the log (shop name, user email…), so it stays readable after a rename. */
  label: string;
  /** Reason, from/to status, counts. Never passwords, tokens or other people's contact details. */
  details?: Record<string, unknown>;
};

/**
 * Records one admin action (task 9.1). Takes a transaction, never the pool, so a log row exists if and only if the
 * change it describes committed. Every admin mutation calls it inside its own transaction.
 */
export async function logAdminAction(tx: DbTx, entry: AdminLogInput): Promise<void> {
  const label =
    entry.label.length > LABEL_MAX ? `${entry.label.slice(0, LABEL_MAX - 1)}…` : entry.label;
  await tx.insert(adminLogs).values({
    adminId: entry.adminId,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    details: { label, ...entry.details },
  });
}
