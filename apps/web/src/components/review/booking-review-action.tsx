'use client';

import type { BookingSummary } from '@barber/shared';
import { Star } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/booking-format';
import { ReviewDialog } from './review-dialog';
import { ReviewStars } from './review-stars';

/**
 * The review part of a past booking (spec 7.2): "Write a review" when it can be reviewed, "Your review"
 * with Edit while editable, a link to My reviews after that, nothing otherwise.
 */
export function BookingReviewAction({ booking }: { booking: BookingSummary }) {
  const [open, setOpen] = useState(false);
  const { review } = booking;
  if (!booking.canReview && !review) return null;

  const base = {
    bookingId: booking.id,
    shopName: booking.shop.name,
    visitLabel: `${formatDateTime(booking.startsAt, booking.shop.timezone)} · ${booking.services
      .map((s) => s.name)
      .join(', ')}`,
  };

  if (!review) {
    return (
      <>
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="h-11 cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90"
        >
          <Star aria-hidden="true" />
          Write a review
        </Button>
        <ReviewDialog target={{ ...base, mode: 'create' }} open={open} onOpenChange={setOpen} />
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-2 text-sm">
        <span className="font-medium">Your review</span>
        <ReviewStars rating={review.rating} />
      </span>
      {review.canEdit ? (
        // The booking does not carry the comment, so editing happens in My reviews, which opens the dialog.
        <Button asChild variant="ghost" className="h-11 cursor-pointer">
          <Link
            href={`/account/reviews?edit=${review.id}`}
            aria-label={`Edit your review of ${booking.shop.name}`}
          >
            Edit review
          </Link>
        </Button>
      ) : (
        <Button asChild variant="link" className="h-11 cursor-pointer px-2 text-brand">
          <Link href="/account/reviews">See your review</Link>
        </Button>
      )}
    </div>
  );
}
