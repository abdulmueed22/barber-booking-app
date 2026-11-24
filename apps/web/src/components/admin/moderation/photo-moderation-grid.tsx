'use client';

import type { AdminPhotoItem } from '@barber/shared';
import { Eye, EyeOff, ImageOff, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminDate } from '@/lib/admin-format';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { useModeratePhoto } from '@/lib/queries/admin';
import { cn } from '@/lib/utils';
import { actionErrorMessage } from '../confirm-action-dialog';

/** Gallery photos with hide / unhide (task 9.4). 2 columns at 360 px, up to 5 on wide screens. */
export function PhotoModerationGrid({
  photos,
  isLoading,
  empty,
}: {
  photos: AdminPhotoItem[] | undefined;
  isLoading: boolean;
  empty: string;
}) {
  const moderate = useModeratePhoto();

  if (isLoading || !photos) {
    return (
      <div
        role="status"
        aria-label="Loading photos"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5"
      >
        {Array.from({ length: 10 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/3] w-full rounded-xl" />
        ))}
      </div>
    );
  }
  if (photos.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
        <ImageOff aria-hidden="true" className="size-8 text-muted-foreground" />
        <p className="font-medium">{empty}</p>
      </div>
    );
  }

  const act = (photo: AdminPhotoItem) => {
    const action = photo.isHidden ? 'unhide' : 'hide';
    moderate.mutate(
      { id: photo.id, action },
      {
        onSuccess: () => toast.success(action === 'hide' ? 'Photo hidden' : 'Photo visible again'),
        onError: (error) => toast.error(actionErrorMessage(error)),
      },
    );
  };

  return (
    <ul
      aria-label="Gallery photos"
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5"
    >
      {photos.map((photo) => {
        const busy = moderate.isPending && moderate.variables?.id === photo.id;
        return (
          <li
            key={photo.id}
            className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div className="relative aspect-[4/3] bg-muted">
              <Image
                src={cloudinaryImageUrl(photo.url, 480)}
                alt={`Gallery photo of ${photo.shop.name}`}
                fill
                sizes="(min-width: 1024px) 20vw, (min-width: 768px) 33vw, 50vw"
                className={cn('object-cover', photo.isHidden && 'opacity-40')}
              />
              {photo.isHidden ? (
                <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-cancelled px-2 py-0.5 text-xs font-medium text-cancelled-foreground">
                  <EyeOff aria-hidden="true" className="size-3" />
                  Hidden
                </span>
              ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-2 p-3">
              <p className="truncate text-sm font-medium" title={photo.shop.name}>
                {photo.shop.name}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {adminDate(photo.createdAt)}
              </p>
              <Button
                type="button"
                variant={photo.isHidden ? 'outline' : 'destructive'}
                className="mt-auto h-11 cursor-pointer"
                disabled={busy}
                onClick={() => act(photo)}
                aria-label={`${photo.isHidden ? 'Unhide' : 'Hide'} photo of ${photo.shop.name}`}
              >
                {busy ? (
                  <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                ) : photo.isHidden ? (
                  <Eye aria-hidden="true" />
                ) : (
                  <EyeOff aria-hidden="true" />
                )}
                {photo.isHidden ? 'Unhide' : 'Hide'}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
