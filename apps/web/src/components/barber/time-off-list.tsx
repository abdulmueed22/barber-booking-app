'use client';

import { CalendarOff, Loader2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { apiErrorMessage } from '@/lib/form-errors';
import { useDeleteTimeOff, useStaff, useTimeOff } from '@/lib/queries/barber';
import { formatShopDateTime } from '@/lib/time-off';
import { TimeOffDialog } from './time-off-dialog';

/** Upcoming time off with delete, and the Add dialog (task 3.9, /barber/hours). */
export function TimeOffList({ timezone }: { timezone: string }) {
  const timeOff = useTimeOff();
  const staff = useStaff();
  const remove = useDeleteTimeOff();
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function onDelete(id: string) {
    setDeletingId(id);
    remove.mutate(id, {
      onSuccess: () => toast.success('Time off deleted'),
      onError: (error) => toast.error(apiErrorMessage(error)),
      onSettled: () => setDeletingId(null),
    });
  }

  let body;
  if (timeOff.isPending) {
    body = (
      <Skeleton role="status" aria-label="Loading time off" className="h-24 w-full rounded-xl" />
    );
  } else if (timeOff.isError) {
    body = (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Time off could not be loaded.
          <Button type="button" variant="outline" onClick={() => void timeOff.refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else if (timeOff.data.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-8 text-center">
        <CalendarOff aria-hidden="true" className="size-7 text-muted-foreground" />
        <p className="font-medium">No upcoming time off</p>
        <p className="text-sm text-muted-foreground">
          Add holidays or a barber&apos;s day off here.
        </p>
      </div>
    );
  } else {
    body = (
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {timeOff.data.map((item) => (
          <li key={item.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
            <div className="flex flex-1 flex-col gap-0.5">
              <p className="font-medium">{item.staffName ?? 'Whole shop'}</p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {formatShopDateTime(item.startsAt, timezone)} –{' '}
                {formatShopDateTime(item.endsAt, timezone)}
              </p>
              {item.reason ? <p className="text-sm text-muted-foreground">{item.reason}</p> : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              className="w-fit text-destructive-text hover:text-destructive-text"
              disabled={deletingId === item.id}
              onClick={() => onDelete(item.id)}
            >
              {deletingId === item.id ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : (
                <Trash2 aria-hidden="true" />
              )}
              Delete<span className="sr-only"> time off</span>
            </Button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button type="button" variant="outline" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          Add time off
        </Button>
      </div>
      {body}
      {adding ? (
        <TimeOffDialog open onOpenChange={setAdding} staff={staff.data ?? []} timezone={timezone} />
      ) : null}
    </div>
  );
}
