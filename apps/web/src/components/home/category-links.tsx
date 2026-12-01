import type { Category } from '@barber/shared';
import { Brush, Palette, Scissors, Sparkles, Tag, type LucideIcon } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { connection } from 'next/server';
import { getCategories } from '@/lib/public-api';

/** Illustrations in /public/illustrations, each on a light disc so it reads in both themes. */
const ART: Record<string, string> = {
  haircut: '/illustrations/haircut.png',
  beard: '/illustrations/beard.png',
  facial: '/illustrations/facial.png',
  colour: '/illustrations/colour.png',
};

/** Categories an admin adds later without artwork fall back to an icon. */
const ICONS: Record<string, LucideIcon> = {
  haircut: Scissors,
  beard: Brush,
  facial: Sparkles,
  colour: Palette,
};

/** Grid of picture cards, two per row on phones (ui-ux-pro-max: visual category navigation). */
export function CategoryChips({ categories }: { categories: Category[] }) {
  if (categories.length === 0) return null;
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {categories.map((c) => {
        const art = ART[c.slug];
        const Icon = ICONS[c.slug] ?? Tag;
        return (
          <li key={c.slug}>
            <Link
              href={`/shops?category=${encodeURIComponent(c.slug)}`}
              className="group flex h-full cursor-pointer flex-col items-center gap-3 rounded-xl border border-border bg-card p-5 text-center font-medium shadow-sm transition-[border-color,box-shadow,color] duration-200 hover:border-brand hover:text-brand hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
            >
              {art ? (
                <Image
                  src={art}
                  alt=""
                  width={96}
                  height={96}
                  className="size-20 transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 sm:size-24"
                />
              ) : (
                <span className="flex size-20 items-center justify-center rounded-full bg-muted sm:size-24">
                  <Icon aria-hidden="true" className="size-8 text-brand" />
                </span>
              )}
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
