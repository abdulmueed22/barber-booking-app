import type { KbDocumentStatus } from '@barber/shared';
import { CircleCheck, CircleX, Loader2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const STATUS: Record<
  KbDocumentStatus,
  { label: string; tone: string; icon: LucideIcon; spin?: boolean }
> = {
  processing: {
    label: 'Indexing',
    tone: 'bg-info text-info-foreground',
    icon: Loader2,
    spin: true,
  },
  indexed: { label: 'Indexed', tone: 'bg-success text-success-foreground', icon: CircleCheck },
  failed: { label: 'Failed', tone: 'bg-destructive text-white', icon: CircleX },
};

/** Knowledge-base document status: colour + icon + label, never colour alone (CLAUDE.md §5). */
export function KbStatusBadge({
  status,
  className,
}: {
  status: KbDocumentStatus;
  className?: string;
}) {
  const { label, tone, icon: Icon, spin } = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
        className,
      )}
    >
      <Icon aria-hidden="true" className={cn('size-3.5', spin && 'motion-safe:animate-spin')} />
      {label}
    </span>
  );
}
