'use client';

import type { PublicService } from '@barber/shared';
import Link from 'next/link';
import { useState } from 'react';
import { formatDuration, formatPrice } from '@/lib/format';

/** Category groups in category order (the API already sorts), "Other" last. */
export function groupServices(
  services: PublicService[],
): { name: string; items: PublicService[] }[] {
  const groups = new Map<string, PublicService[]>();
  for (const s of services) {
    const key = s.categoryName ?? 'Other';
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const named = [...groups.entries()].filter(([name]) => name !== 'Other');
  const other = groups.get('Other');
  return [
    ...named.map(([name, items]) => ({ name, items })),
    ...(other ? [{ name: 'Other', items: other }] : []),
  ];
}

const LONG_DESCRIPTION = 120;

function Description({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG_DESCRIPTION;
  return (
    <div className="text-sm text-muted-foreground">
      <p className={long && !open ? 'line-clamp-2' : undefined}>{text}</p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="mt-1 inline-flex min-h-11 cursor-pointer items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none sm:min-h-0"
        >
          {open ? 'Less' : 'More'}
        </button>
      )}
    </div>
  );
}

export function ServicesList({ services, slug }: { services: PublicService[]; slug: string }) {
  if (services.length === 0) {
    return <p className="text-muted-foreground">This shop hasn&apos;t listed services yet.</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      {groupServices(services).map((group) => (
        <div key={group.name}>
          <h3 className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            {group.name}
          </h3>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {group.items.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{s.name}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {formatDuration(s.durationMin)}
                  </p>
                  {s.description && <Description text={s.description} />}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="font-semibold tabular-nums">{formatPrice(s.price)}</span>
                  <Link
                    href={`/book/${slug}?services=${s.id}`}
                    aria-label={`Book ${s.name}`}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-sm text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
                  >
                    Book
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
