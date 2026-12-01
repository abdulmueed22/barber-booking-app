import Image from 'next/image';
import Link from 'next/link';
import { hrefFor, withFilter, type SearchState } from '@/lib/shop-search';

const linkClass =
  'inline-flex min-h-11 cursor-pointer items-center rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none';

/** Suggestions that each remove the most limiting filter first (ui-ux-pro-max: no dead ends). */
export function suggestionsFor(state: SearchState): { label: string; href: string }[] {
  const s: { label: string; href: string }[] = [];
  if (state.openNow)
    s.push({
      label: 'Remove “Open now”',
      href: hrefFor(withFilter(state, { openNow: undefined })),
    });
  if (state.radiusKm !== undefined && state.radiusKm < 10) {
    s.push({ label: 'Search within 10 km', href: hrefFor(withFilter(state, { radiusKm: 10 })) });
  }
  if (state.minRating !== undefined) {
    s.push({ label: 'Any rating', href: hrefFor(withFilter(state, { minRating: undefined })) });
  }
  if (state.minPrice !== undefined || state.maxPrice !== undefined) {
    s.push({
      label: 'Any price',
      href: hrefFor(withFilter(state, { minPrice: undefined, maxPrice: undefined })),
    });
  }
  if (state.q && state.city) {
    s.push({
      label: `Search all of ${state.city}`,
      href: hrefFor(withFilter(state, { q: undefined })),
    });
  }
  s.push({ label: 'Clear all filters', href: '/shops' });
  return s.slice(0, 4);
}

export function NoResults({ state }: { state: SearchState }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <Image src="/illustrations/shaving.png" alt="" width={80} height={80} className="size-20" />
      <h2 className="font-heading text-xl font-semibold">No barbershops match your search</h2>
      <p className="text-muted-foreground">Try one of these:</p>
      <ul className="flex flex-wrap justify-center gap-x-6">
        {suggestionsFor(state).map((s) => (
          <li key={s.label}>
            <Link href={s.href} className={linkClass}>
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PageNotFound({ firstPage }: { firstPage: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <h2 className="font-heading text-xl font-semibold">This page doesn&apos;t exist</h2>
      <Link href={firstPage} className={linkClass}>
        Go to page 1
      </Link>
    </div>
  );
}
