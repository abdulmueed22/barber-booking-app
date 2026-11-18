import type { ShopCard as ShopCardData } from '@barber/shared';
import { AlertCircle, Store } from 'lucide-react';
import Link from 'next/link';
import { connection } from 'next/server';
import { FavouriteButton } from '@/components/shop/favourite-button';
import { ShopCard } from '@/components/shop/shop-card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getTopRatedShops } from '@/lib/public-api';

export function TopRatedGrid({ shops }: { shops: ShopCardData[] | null }) {
  if (shops === null) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertDescription>
          <p>
            We couldn&apos;t load shops right now.{' '}
            <Link href="/" className="cursor-pointer font-medium underline underline-offset-4">
              Try again
            </Link>
          </p>
        </AlertDescription>
      </Alert>
    );
  }
  if (shops.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">
        <Store aria-hidden="true" className="size-8" />
        <p>No shops are listed yet. Check back soon.</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {shops.map((shop) => (
        <li key={shop.id} className="flex">
          <div className="w-full">
            <ShopCard
              shop={shop}
              action={<FavouriteButton shopId={shop.id} shopName={shop.name} />}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Six best-rated shops. A failure shows an inline error; the rest of the page still works. */
export async function TopRatedShops() {
  await connection();
  let shops: ShopCardData[] | null;
  try {
    shops = await getTopRatedShops();
  } catch {
    shops = null;
  }
  return <TopRatedGrid shops={shops} />;
}
