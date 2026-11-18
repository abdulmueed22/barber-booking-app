import type { Category } from '@barber/shared';
import { Brush, Palette, Scissors, Sparkles, Tag, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { connection } from 'next/server';
import { getCategories } from '@/lib/public-api';

const ICONS: Record<string, LucideIcon> = {
  haircut: Scissors,
  beard: Brush,
  facial: Sparkles,
  colour: Palette,
};

/** Wrapping row of chip links; chips never clip (ui-ux-pro-max: chip collection reflow). */
export function CategoryChips({ categories }: { categories: Category[] }) {
  if (categories.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-3">
      {categories.map((c) => {
        const Icon = ICONS[c.slug] ?? Tag;
        return (
          <li key={c.slug}>
            <Link
              href={`/shops?category=${encodeURIComponent(c.slug)}`}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium shadow-sm transition-colors duration-200 hover:border-brand hover:text-brand focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
            >
              <Icon aria-hidden="true" className="size-4" />
              {c.name}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export async function CategoryLinks() {
  await connection();
  const categories = await getCategories().catch(() => []);
  return <CategoryChips categories={categories} />;
}
