import type { Metadata } from 'next';
import Link from 'next/link';
import { ProsePage, type TocItem } from '@/components/static/prose-page';
import { LEGAL_UPDATED, SUPPORT_EMAIL } from '@/lib/site';
import { pageOpenGraph } from '@/lib/seo';

const description = 'The rules for using Barber Booking as a customer or a barbershop.';

export const metadata: Metadata = {
  title: 'Terms of use',
  description,
  alternates: { canonical: '/terms' },
  openGraph: pageOpenGraph('Terms of use · Barber Booking', description, '/terms'),
};

const TOC: TocItem[] = [
  { id: 'accounts', label: 'Accounts' },
  { id: 'bookings', label: 'Bookings and cancellations' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'shops', label: 'Shops' },
  { id: 'use', label: 'Acceptable use' },
  { id: 'liability', label: 'Liability' },
  { id: 'changes', label: 'Changes' },
];

/** `/terms` (task 11.4). Template text for a demo project. */
export default function TermsPage() {
  return (
    <ProsePage
      title="Terms of use"
      intro={description}
      updated={LEGAL_UPDATED}
      demoNotice
      toc={TOC}
    >
      <section aria-labelledby="accounts">
        <h2 id="accounts">Accounts</h2>
        <p>
          You sign up as a customer or as a barber. Keep your password private; you are responsible
          for what happens under your account. You must verify your email before your first booking.
        </p>
      </section>
      <section aria-labelledby="bookings">
        <h2 id="bookings">Bookings and cancellations</h2>
        <ul>
          <li>A booking is a request for a time slot at a shop. Some shops confirm it by hand.</li>
          <li>You can cancel or reschedule from your account until 2 hours before the start.</li>
          <li>A barber may cancel a booking, with a reason, and you are told by email.</li>
          <li>Payment happens at the shop. Barber Booking does not take payments.</li>
          <li>Repeated no-shows may lead a shop or an admin to limit your account.</li>
        </ul>
      </section>
      <section aria-labelledby="reviews">
        <h2 id="reviews">Reviews</h2>
        <p>
          You can review a shop once per completed visit and edit it for 7 days. Reviews must be
          honest and about your own visit. Anyone can report a review; admins may hide reviews that
          break these terms.
        </p>
      </section>
      <section aria-labelledby="shops">
        <h2 id="shops">Shops</h2>
        <p>
          New shops appear in search only after an admin approves them. Owners must keep prices,
          hours and photos accurate. An admin may suspend a shop that misleads customers or breaks
          these terms.
        </p>
      </section>
      <section aria-labelledby="use">
        <h2 id="use">Acceptable use</h2>
        <p>
          Do not use the service for spam, fake bookings or fake reviews, do not try to access other
          people&apos;s data, and do not overload or attack the service.
        </p>
      </section>
      <section aria-labelledby="liability">
        <h2 id="liability">Liability</h2>
        <p>
          The service is provided as is. The haircut and any agreement about it are between you and
          the shop. We are not liable for a shop&apos;s services, prices or cancellations.
        </p>
      </section>
      <section aria-labelledby="changes">
        <h2 id="changes">Changes</h2>
        <p>
          We may update these terms and will change the date at the top. Questions:{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. See also the{' '}
          <Link href="/privacy">Privacy policy</Link>.
        </p>
      </section>
    </ProsePage>
  );
}
