'use client';

import type { MyReview } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import { EyeOff, MessageSquareQuote, Pencil, Store } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { ReviewStars } from './review-stars';

type Props = { review: MyReview; onEdit: (review: MyReview) => void };

/** One review in My reviews (spec 7.2): shop, visit, stars, comment, the shop's reply, and the edit window. */
export function MyReviewCard({ review, onEdit }: Props) {
  const tz = review.shop.timezone;
  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        {review.shop.logoUrl ? (
          <Image
            src={cloudinaryImageUrl(review.shop.logoUrl, 96)}
            alt={review.shop.name}
            width={48}
            height={48}
            className="size-12 shrink-0 rounded-full border border-border object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          >
            <Store className="size-5" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-lg leading-snug font-semibold">
              <Link
                href={`/shops/${review.shop.slug}`}
                className="cursor-pointer hover:text-brand focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                {review.shop.name}
              </Link>
            </h2>
            {review.isHidden && (
              <Badge variant="secondary" className="gap-1 bg-muted text-muted-foreground">
                <EyeOff aria-hidden="true" className="size-3.5" />
                Hidden by a moderator
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground tabular-nums">
            Visit on{' '}
            <time dateTime={review.visit.startsAt}>
              {formatInTimeZone(review.visit.startsAt, tz, 'dd MMM yyyy')}
            </time>
            {review.visit.services.length > 0 && ` · ${review.visit.services.join(', ')}`}
          </p>
          <ReviewStars rating={review.rating} className="mt-1" />
        </div>
      </div>
      {review.comment && <p className="whitespace-pre-line">{review.comment}</p>}
      {review.barberReply && (
        <div className="ml-4 rounded-lg bg-muted p-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold">
            <MessageSquareQuote aria-hidden="true" className="size-4" />
            Reply from the shop
          </p>
          <p className="mt-1 whitespace-pre-line">{review.barberReply}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
        {review.canEdit ? (
          <>
            <span className="text-muted-foreground tabular-nums">
              Editable until {formatInTimeZone(review.editableUntil, tz, 'dd MMM yyyy')}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => onEdit(review)}
              className="h-11 cursor-pointer"
              aria-label={`Edit your review of ${review.shop.name}`}
            >
              <Pencil aria-hidden="true" />
              Edit
            </Button>
          </>
        ) : (
          !review.isHidden && <span className="text-muted-foreground">Editing closed</span>
        )}
      </div>
    </article>
  );
}
