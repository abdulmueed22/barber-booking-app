'use client';

import { Heart } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';
import { useMe } from '@/lib/queries/auth';
import { useFavouriteIds, useToggleFavourite } from '@/lib/queries/favourites';
import { cn } from '@/lib/utils';

/** Exposed for tests; the browser navigation used for guests. */
export const favouriteNavigation = {
  assign: (url: string) => window.location.assign(url),
};

const noop = () => () => undefined;

const base =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none disabled:cursor-default motion-reduce:transition-none';

/**
 * Heart toggle. Guests are sent to log in and back; barbers and admins see nothing (favourites are
 * for customers). Same size while loading, so nothing shifts.
 */
export function FavouriteButton({
  shopId,
  shopName,
  variant = 'card',
  onRemoved,
}: {
  shopId: string;
  shopName: string;
  variant?: 'card' | 'inline';
  /** Called after a successful remove (the favourites page offers Undo). */
  onRemoved?: () => void;
}) {
  // Server HTML and the hydration pass both show the loading state, whatever the cache holds.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const me = useMe();
  const isCustomer = me.data?.role === 'customer';
  const ids = useFavouriteIds(isCustomer);
  const toggle = useToggleFavourite();

  if (hydrated && me.data && me.data.role !== 'customer') return null;

  const saved = ids.data?.includes(shopId) ?? false;
  const loading = !hydrated || me.isPending || (isCustomer && ids.isPending);
  const className = cn(
    base,
    variant === 'card'
      ? 'size-11 bg-card/90 shadow-sm hover:bg-card'
      : 'border border-border px-3 hover:border-brand',
  );
  const icon = (
    <Heart
      aria-hidden="true"
      className={cn('size-5', saved ? 'fill-brand text-brand' : 'text-foreground')}
    />
  );
  const text = variant === 'inline' && (
    <span className="hidden text-sm font-medium sm:inline">{saved ? 'Saved' : 'Save'}</span>
  );

  if (loading) {
    return (
      <button
        type="button"
        disabled
        aria-label={`Save ${shopName} to favourites`}
        className={className}
      >
        {icon}
        {text}
      </button>
    );
  }

  if (!me.data) {
    return (
      <button
        type="button"
        aria-label={`Save ${shopName} to favourites`}
        className={className}
        onClick={() => {
          const { pathname, search } = window.location;
          favouriteNavigation.assign(`/login?next=${encodeURIComponent(`${pathname}${search}`)}`);
        }}
      >
        {icon}
        {text}
      </button>
    );
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${shopName} from favourites` : `Save ${shopName} to favourites`}
      disabled={toggle.isPending}
      className={className}
      onClick={() =>
        toggle.mutate(
          { shopId, save: !saved },
          {
            onSuccess: () => {
              if (saved) onRemoved?.();
            },
            onError: (error) => {
              toast.error(
                error instanceof ApiError && error.code === 'FAVOURITE_LIMIT'
                  ? error.message
                  : "Couldn't update favourites. Try again.",
              );
            },
          },
        )
      }
    >
      {icon}
      {text}
    </button>
  );
}
