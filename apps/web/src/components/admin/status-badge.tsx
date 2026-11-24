import { SHOP_STATUS_LABELS, type ShopStatus } from '@barber/shared';
import {
  Ban,
  CircleCheck,
  CircleSlash,
  Clock,
  ShieldOff,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const base =
  'inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap';

const SHOP: Record<ShopStatus, { tone: string; icon: LucideIcon }> = {
  pending: { tone: 'bg-warning text-warning-foreground', icon: Clock },
  approved: { tone: 'bg-success text-success-foreground', icon: CircleCheck },
  rejected: { tone: 'bg-destructive text-white', icon: CircleSlash },
  suspended: { tone: 'bg-cancelled text-cancelled-foreground', icon: Ban },
};

/** Shop status: colour + icon + label, never colour alone (CLAUDE.md §5). */
export function ShopStatusBadge({ status, className }: { status: ShopStatus; className?: string }) {
  const { tone, icon: Icon } = SHOP[status];
  return (
    <span className={cn(base, tone, className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      {SHOP_STATUS_LABELS[status]}
    </span>
  );
}

/** Account status of a user. */
export function UserStatusBadge({
  isActive,
  className,
}: {
  isActive: boolean;
  className?: string;
}) {
  const Icon = isActive ? UserCheck : ShieldOff;
  return (
    <span
      className={cn(
        base,
        isActive ? 'bg-success text-success-foreground' : 'bg-cancelled text-cancelled-foreground',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {isActive ? 'Active' : 'Deactivated'}
    </span>
  );
}
