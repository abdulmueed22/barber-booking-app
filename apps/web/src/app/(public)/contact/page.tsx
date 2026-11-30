import { HelpCircle, Mail, MessageCircle, Store } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProsePage } from '@/components/static/prose-page';
import { SUPPORT_EMAIL } from '@/lib/site';
import { pageOpenGraph } from '@/lib/seo';

const description = 'How to reach the Barber Booking team for help with bookings or your shop.';

export const metadata: Metadata = {
  title: 'Contact',
  description,
  alternates: { canonical: '/contact' },
  openGraph: pageOpenGraph('Contact Barber Booking', description, '/contact'),
};

/** `/contact` (task 11.4). Static: no form, so no new API (spec 11 §6 Q4). */
export default function ContactPage() {
  return (
    <ProsePage title="Contact us" intro="Most answers are one click away. If not, write to us.">
      <ul className="grid gap-4 sm:grid-cols-2">
        <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
          <HelpCircle aria-hidden="true" className="size-6 text-brand" />
          <h2 className="font-heading !text-lg font-semibold">Help centre</h2>
          <p className="text-muted-foreground">
            Booking, cancelling, reviews and accounts are covered in the{' '}
            <Link href="/help">Help centre</Link>.
          </p>
        </li>
        <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
          <MessageCircle aria-hidden="true" className="size-6 text-brand" />
          <h2 className="font-heading !text-lg font-semibold">Ask the assistant</h2>
          <p className="text-muted-foreground">
            The chat button at the bottom right answers questions about shops and how the app works.
          </p>
        </li>
        <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
          <Mail aria-hidden="true" className="size-6 text-brand" />
          <h2 className="font-heading !text-lg font-semibold">Email support</h2>
          <p className="text-muted-foreground">
            Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We reply within two
            working days.
          </p>
        </li>
        <li className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
          <Store aria-hidden="true" className="size-6 text-brand" />
          <h2 className="font-heading !text-lg font-semibold">For shop owners</h2>
          <p className="text-muted-foreground">
            Questions about approval, your listing or bookings? Email us from the address on your
            barber account so we can find your shop.
          </p>
        </li>
      </ul>
    </ProsePage>
  );
}
