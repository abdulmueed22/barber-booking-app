'use client';

import { GALLERY_MAX, type MyShop, type ShopPhoto } from '@barber/shared';
import { ArrowLeft, ArrowRight, EyeOff, Loader2, Trash2 } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { toast } from 'sonner';
import { ImageUploader } from '@/components/shop/image-uploader';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { apiErrorMessage } from '@/lib/form-errors';
import {
  useAddPhoto,
  useDeletePhoto,
  useRemoveBrandImage,
  useReorderPhotos,
  useSetBrandImage,
} from '@/lib/queries/barber';

function BrandImage({ shop, kind }: { shop: MyShop; kind: 'logo' | 'cover' }) {
  const save = useSetBrandImage(kind);
  const remove = useRemoveBrandImage(kind);
  const url = kind === 'logo' ? shop.logoUrl : shop.coverUrl;
  const label = kind === 'logo' ? 'Logo' : 'Cover photo';

  return (
    <div className="flex flex-col gap-2">
      <ImageUploader
        purpose={kind}
        label={label}
        alt={`${shop.name} ${kind === 'logo' ? 'logo' : 'cover photo'}`}
        aspect={kind === 'logo' ? 'square' : 'wide'}
        currentUrl={url}
        hint={
          kind === 'logo'
            ? 'Square image. JPG, PNG or WebP, up to 5 MB'
            : 'Wide image shown at the top of your page. JPG, PNG or WebP, up to 5 MB'
        }
        onUploaded={async (publicId) => {
          await save.mutateAsync(publicId);
          toast.success(`${label} saved`);
        }}
      />
      {url ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 w-fit text-destructive-text hover:text-destructive-text"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => toast.success(`${label} removed`),
              onError: (error) => toast.error(apiErrorMessage(error)),
            })
          }
        >
          {remove.isPending ? (
            <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Trash2 aria-hidden="true" />
          )}
          Remove {label.toLowerCase()}
        </Button>
      ) : null}
    </div>
  );
}

/** Logo and cover uploaders. */
export function BrandImages({ shop }: { shop: MyShop }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-[12rem_1fr]">
      <BrandImage shop={shop} kind="logo" />
      <BrandImage shop={shop} kind="cover" />
    </div>
  );
}

function move(ids: readonly string[], index: number, delta: number): string[] {
  const next = [...ids];
  const [item] = next.splice(index, 1);
  next.splice(index + delta, 0, item!);
  return next;
}

/** Up to 10 gallery photos with delete and move left/right (no drag-only control). */
export function GalleryManager({ shop }: { shop: MyShop }) {
  const add = useAddPhoto();
  const remove = useDeletePhoto();
  const reorder = useReorderPhotos();
  const [deleting, setDeleting] = useState<ShopPhoto | null>(null);
  const photos = shop.photos;
  const full = photos.length >= GALLERY_MAX;

  function shift(index: number, delta: number) {
    reorder.mutate(
      move(
        photos.map((p) => p.id),
        index,
        delta,
      ),
      { onError: (error) => toast.error(apiErrorMessage(error)) },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        {photos.length} of {GALLERY_MAX} photos
      </p>
      {photos.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={photo.id} className="flex flex-col gap-2">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted">
                <Image
                  src={cloudinaryImageUrl(photo.url, 480)}
                  alt={`${shop.name} gallery photo ${index + 1}`}
                  fill
                  sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
                  className="object-cover"
                />
                {photo.isHidden ? (
                  <Badge className="absolute top-2 left-2 gap-1 bg-warning text-warning-foreground">
                    <EyeOff aria-hidden="true" />
                    Hidden by admin
                  </Badge>
                ) : null}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move photo ${index + 1} left`}
                    disabled={index === 0 || reorder.isPending}
                    onClick={() => shift(index, -1)}
                  >
                    <ArrowLeft aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Move photo ${index + 1} right`}
                    disabled={index === photos.length - 1 || reorder.isPending}
                    onClick={() => shift(index, 1)}
                  >
                    <ArrowRight aria-hidden="true" />
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete photo ${index + 1}`}
                  className="text-destructive-text hover:text-destructive-text"
                  onClick={() => setDeleting(photo)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {full ? (
        <p className="text-sm text-muted-foreground">
          Your gallery is full. Delete a photo to add another.
        </p>
      ) : (
        <ImageUploader
          purpose="gallery"
          label="Add a gallery photo"
          alt=""
          aspect="wide"
          hint="Your chairs, your work, your shop front. JPG, PNG or WebP, up to 5 MB"
          onUploaded={async (publicId) => {
            await add.mutateAsync(publicId);
            toast.success('Photo added');
          }}
        />
      )}

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && !remove.isPending && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this photo?</AlertDialogTitle>
            <AlertDialogDescription>
              It is removed from your gallery and from our image storage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                if (!deleting) return;
                remove.mutate(deleting.id, {
                  onSuccess: () => {
                    setDeleting(null);
                    toast.success('Photo deleted');
                  },
                  onError: (error) => toast.error(apiErrorMessage(error)),
                });
              }}
            >
              {remove.isPending ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Logo, cover and gallery together (wizard step 5). */
export function PhotoManager({ shop }: { shop: MyShop }) {
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="photos-brand" className="flex flex-col gap-4">
        <h3 id="photos-brand" className="text-base font-semibold">
          Logo and cover
        </h3>
        <BrandImages shop={shop} />
      </section>
      <section aria-labelledby="photos-gallery" className="flex flex-col gap-4">
        <h3 id="photos-gallery" className="text-base font-semibold">
          Gallery
        </h3>
        <GalleryManager shop={shop} />
      </section>
    </div>
  );
}
