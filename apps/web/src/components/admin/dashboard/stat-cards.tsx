import type { AdminStats } from '@barber/shared';
import { CalendarCheck, CalendarDays, Store, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

const number = new Intl.NumberFormat('en-PK');

function StatCard({
  label,
  value,
  icon: Icon,
  children,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">{label}</h2>
        <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
      </div>
      <p className="flex flex-col gap-1">
        <span className="text-3xl font-semibold tabular-nums">{number.format(value)}</span>
        {children ? <span className="text-sm text-muted-foreground">{children}</span> : null}
      </p>
    </div>
  );
}

/** The four headline numbers (task 9.5). 1 column at 360 px, 2 at 768, 4 from 1024. */
export function StatCards({ stats }: { stats: AdminStats }) {
  const { users, shops, bookings } = stats;
  return (
    <section aria-label="Key numbers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard label="Users" value={users.total} icon={Users}>
        {number.format(users.newThisMonth)} new this month · {number.format(users.barbers)} barbers
      </StatCard>
      <StatCard label="Live shops" value={shops.approved} icon={Store}>
        <Link
          href="/admin/shops"
          className="cursor-pointer underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {number.format(shops.pending)} pending
        </Link>{' '}
        · {number.format(shops.suspended)} suspended
      </StatCard>
      <StatCard label="Bookings today" value={bookings.today} icon={CalendarCheck}>
        {number.format(bookings.upcoming)} upcoming in total
      </StatCard>
      <StatCard label="Bookings this month" value={bookings.thisMonth} icon={CalendarDays}>
        Cancelled bookings not counted
      </StatCard>
    </section>
  );
}
