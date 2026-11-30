'use client';

import { AlertCircle, Heart, Inbox } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ResultsPagination } from '@/components/search/results-pagination';
import { EmptyState } from '@/components/states/empty-state';
import { FavouriteButton } from '@/components/shop/favourite-button';
import { ShopGridSkeleton } from '@/components/shop/shop-card-skeleton';
import { ShopCard } from '@/components/shop/shop-card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useFavourites, useToggleFavourite } from '@/lib/queries/favourites';

function pageFrom(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/** The customer's saved shops. Removing one offers Undo. */
export function FavouritesGrid() {
  const page = pageFrom(useSearchParams().get('page'));
  const favourites = useFavourites(page);
  const toggle = useToggleFavourite();

  if (favourites.isPending) return <ShopGridSkeleton count={6} label="Loading favourites" />;

  if (favourites.isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load your favourites.</AlertTitle>
        <AlertDescription>
          <Button
            variant="outline"
            className="mt-2 h-11 cursor-pointer"
            onClick={() => void favourites.refetch()}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { data, meta } = favourites.data;
  if (meta.total === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <Heart aria-hidden="true" className="size-10 text-brand" />
        <h2 className="font-heading text-xl font-semibold">No favourites yet</h2>
        <p className="text-muted-foreground">Tap the heart on any shop to save it here.</p>
        <Button
          asChild
          className="mt-2 h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          <Link href="/shops">Find a barber</Link>
        </Button>
      </div>
    );
  }

  // A later page emptied by removing its last card (Phase 4 review): point back to page 1.
  if (data.length === 0) {
    return (
      <EmptyState
        icon={<Inbox />}
        title="This page is empty"
        description="Your other saved shops are on the first page."
        action={
          <Button asChild variant="outline" className="h-11 w-full cursor-pointer sm:w-auto">
            <Link href="/account/favourites">Go to page 1</Link>
          </Button>
        }
      />
    );
  }

  const undo = (shopId: string, shopName: string) => {
    toast(`Removed ${shopName} from favourites`, {
      action: {
        label: 'Undo',
        onClick: () => toggle.mutate({ shopId, save: true }),
      },
    });
  };

  return (
    <>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((shop) => (
          <li key={shop.id}>
            <ShopCard
              shop={shop}
              headingLevel="h2"
              action={
                <FavouriteButton
                  shopId={shop.id}
                  shopName={shop.name}
                  onRemoved={() => undo(shop.id, shop.name)}
                />
              }
            />
          </li>
        ))}
      </ul>
      <ResultsPagination
        page={page}
        totalPages={Math.max(1, Math.ceil(meta.total / meta.limit))}
        hrefFor={(p) => (p > 1 ? `/account/favourites?page=${p}` : '/account/favourites')}
      />
    </>
  );
}
