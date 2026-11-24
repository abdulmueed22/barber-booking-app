'use client';

import type { AdminStats, AdminStatsPoint, StatsRange } from '@barber/shared';
import { format, parseISO } from 'date-fns';
import { Table2, TrendingUp } from 'lucide-react';
import { useSyncExternalStore, useState } from 'react';
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

/** One series in brand gold (validated; cancelled counts go to the tooltip, caption and table). */
const CONFIG = { bookings: { label: 'Bookings', color: 'var(--brand)' } } satisfies ChartConfig;

const RANGES: { value: StatsRange; label: string }[] = [
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: '12m', label: '12 months' },
];

const number = new Intl.NumberFormat('en-PK');

export function pointLabel(date: string, bucket: 'day' | 'month', long = false): string {
  return bucket === 'month'
    ? format(parseISO(`${date}-01`), long ? 'MMMM yyyy' : 'MMM yyyy')
    : format(parseISO(date), long ? 'EEE d MMM yyyy' : 'd MMM');
}

/** "1,204 bookings in the last 30 days, up 12% on the 30 days before." */
export function trendSummary(stats: AdminStats['series'], range: StatsRange): string {
  const points = stats.points;
  const total = points.reduce((sum, p) => sum + p.bookings, 0);
  const cancelled = points.reduce((sum, p) => sum + p.cancelled, 0);
  const span = RANGES.find((r) => r.value === range)?.label ?? '';
  const half = Math.floor(points.length / 2);
  const first = points.slice(0, half).reduce((s, p) => s + p.bookings, 0);
  const second = points.slice(half).reduce((s, p) => s + p.bookings, 0);
  let trend = '';
  if (first > 0) {
    const change = Math.round(((second - first) / first) * 100);
    trend =
      change === 0
        ? ' Flat between the two halves of the period.'
        : ` ${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)}% in the second half of the period.`;
  }
  return `${number.format(total)} bookings in the last ${span}, ${number.format(cancelled)} cancelled.${trend}`;
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => true,
  );
}

function ChartTip({
  active,
  payload,
  bucket,
}: {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
  bucket: 'day' | 'month';
}) {
  const point = payload?.[0]?.payload as AdminStatsPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
      <p className="text-muted-foreground">{pointLabel(point.date, bucket, true)}</p>
      <p className="flex items-center gap-2">
        <span aria-hidden="true" className="h-0.5 w-3 rounded-full bg-brand" />
        <span className="font-semibold tabular-nums">{number.format(point.bookings)}</span>
        <span className="text-muted-foreground">bookings</span>
      </p>
      <p className="pl-5 text-muted-foreground tabular-nums">
        {number.format(point.cancelled)} cancelled
      </p>
    </div>
  );
}

/** Bookings over time (task 9.5), with a range switch and a table view as the accessible fallback. */
export function BookingsChart({
  stats,
  range,
  onRangeChange,
  isFetching,
}: {
  stats: AdminStats;
  range: StatsRange;
  onRangeChange: (range: StatsRange) => void;
  isFetching: boolean;
}) {
  const [asTable, setAsTable] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const { bucket, points } = stats.series;

  return (
    <figure
      aria-busy={isFetching}
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
          <TrendingUp aria-hidden="true" className="size-5 text-muted-foreground" />
          Bookings over time
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Time range"
            value={range}
            onValueChange={(value) => value && onRangeChange(value as StatsRange)}
          >
            {RANGES.map((r) => (
              <ToggleGroupItem key={r.value} value={r.value} className="h-11 cursor-pointer px-3">
                {r.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            type="button"
            variant="ghost"
            className="h-11 cursor-pointer"
            aria-pressed={asTable}
            onClick={() => setAsTable((v) => !v)}
          >
            <Table2 aria-hidden="true" />
            {asTable ? 'Show chart' : 'Show as table'}
          </Button>
        </div>
      </div>

      {asTable ? (
        <div className="max-h-80 overflow-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bucket === 'month' ? 'Month' : 'Day'}</TableHead>
                <TableHead className="text-right">Bookings</TableHead>
                <TableHead className="text-right">Cancelled</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {points.map((p) => (
                <TableRow key={p.date}>
                  <TableCell>{pointLabel(p.date, bucket, true)}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.bookings}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.cancelled}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ChartContainer config={CONFIG} className="aspect-auto h-56 w-full sm:h-72">
          <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              minTickGap={24}
              tickMargin={8}
              tickFormatter={(d: string) => pointLabel(d, bucket)}
            />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={48} />
            <ChartTooltip
              cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
              content={({ active, payload }) => (
                <ChartTip active={active} payload={payload} bucket={bucket} />
              )}
            />
            <Line
              dataKey="bookings"
              type="monotone"
              stroke="var(--color-bookings)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--card)' }}
              isAnimationActive={!reducedMotion}
            />
          </LineChart>
        </ChartContainer>
      )}
      <figcaption className="text-sm text-muted-foreground">
        {trendSummary(stats.series, range)}
      </figcaption>
    </figure>
  );
}
