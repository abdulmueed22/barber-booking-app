'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cloudinaryImageUrl } from '@/lib/cloudinary';

type Photo = { id: string; url: string };

/** Thumbnail grid with a lightbox: arrow keys move, Escape closes, focus returns to the thumbnail. */
export function PhotoGallery({ photos, shopName }: { photos: Photo[]; shopName: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastOpened = useRef(0);
  if (photos.length === 0) return null;

  const count = photos.length;
  const move = (step: number) => setIndex((i) => (i === null ? i : (i + step + count) % count));
  const onKeyDown = (event: KeyboardEvent) => {
    if (count < 2) return;
    if (event.key === 'ArrowRight') move(1);
    if (event.key === 'ArrowLeft') move(-1);
  };
  const current = index === null ? null : photos[index];

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <button
              ref={(el) => {
                thumbs.current[i] = el;
              }}
              type="button"
              onClick={() => {
                lastOpened.current = i;
                setIndex(i);
              }}
              aria-label={`Open photo ${i + 1} of ${count}`}
              className="relative block aspect-square w-full cursor-pointer overflow-hidden rounded-lg bg-muted transition-opacity duration-200 hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
            >
              <Image
                src={cloudinaryImageUrl(photo.url, 400)}
                alt=""
                fill
                sizes="(min-width: 1024px) 15vw, (min-width: 640px) 30vw, 50vw"
                className="object-cover"
              />
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={index !== null} onOpenChange={(open) => !open && setIndex(null)}>
        <DialogContent
          className="max-w-4xl gap-3 p-3 sm:p-4"
          onKeyDown={onKeyDown}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            thumbs.current[lastOpened.current]?.focus();
          }}
        >
          <DialogTitle className="sr-only">{shopName} photos</DialogTitle>
          <DialogDescription className="sr-only">
            Use the arrow keys to move between photos.
          </DialogDescription>
          {current && (
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted">
              <Image
                src={cloudinaryImageUrl(current.url, 1600)}
                alt={`${shopName} photo ${index! + 1} of ${count}`}
                fill
                sizes="(min-width: 896px) 896px, 100vw"
                className="object-contain"
              />
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            {count > 1 ? (
              <Button
                variant="outline"
                className="h-11 cursor-pointer"
                onClick={() => move(-1)}
                aria-label="Previous photo"
              >
                <ChevronLeft aria-hidden="true" />
                <span className="hidden sm:inline">Previous</span>
              </Button>
            ) : (
              <span />
            )}
            <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
              {index === null ? '' : `${index + 1} / ${count}`}
            </p>
            {count > 1 ? (
              <Button
                variant="outline"
                className="h-11 cursor-pointer"
                onClick={() => move(1)}
                aria-label="Next photo"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight aria-hidden="true" />
              </Button>
            ) : (
              <span />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
