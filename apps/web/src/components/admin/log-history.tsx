import type { AdminLogEntry } from '@barber/shared';
import { History } from 'lucide-react';
import { adminDateTime } from '@/lib/admin-format';

/** Recent admin actions on one shop or user (tasks 9.2, 9.3). */
export function LogHistory({ entries }: { entries: AdminLogEntry[] }) {
  return (
    <section
      aria-labelledby="history-title"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <h2 id="history-title" className="font-heading text-lg font-semibold">
        Action history
      </h2>
      {entries.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <History aria-hidden="true" className="size-4" />
          No admin actions yet.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {entries.map((e) => (
            <li key={e.id} className="border-l-2 border-border pl-3 text-sm">
              <p className="font-medium">{e.actionLabel}</p>
              <p className="text-muted-foreground">
                {e.admin.name} · <time dateTime={e.createdAt}>{adminDateTime(e.createdAt)}</time>
              </p>
              {typeof e.details.reason === 'string' ? (
                <p className="mt-1 break-words">Reason: {e.details.reason}</p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
