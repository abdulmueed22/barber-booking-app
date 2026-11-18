import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Open/closed pill. The label is always text, never colour alone (CLAUDE.md §5). */
export function OpenBadge({ isOpen, className }: { isOpen: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        isOpen ? 'bg-success text-success-foreground' : 'bg-cancelled text-cancelled-foreground',
        className,
      )}
    >
      {isOpen && <Clock aria-hidden="true" className="size-3" />}
      {isOpen ? 'Open now' : 'Closed'}
    </span>
  );
}
