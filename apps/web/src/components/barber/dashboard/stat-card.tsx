import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One dashboard number with icon and label (spec 6.5). A whole-card link when `href` is set. */
export function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  iconClassName,
  href,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon: LucideIcon;
  iconClassName?: string;
  href?: string;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon aria-hidden="true" className={cn('size-4', iconClassName)} />
        {label}
      </span>
      <span className="text-3xl font-semibold tabular-nums">{value}</span>
      {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
    </>
  );
  const base = 'flex min-h-28 flex-col gap-1 rounded-xl border border-border bg-card p-4 shadow-sm';
  if (!href) return <div className={base}>{body}</div>;
  return (
    <Link
      href={href}
      className={cn(
        base,
        'cursor-pointer transition-shadow duration-200 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none',
      )}
    >
      {body}
    </Link>
  );
}
