import { CalendarCheck, Scissors, Search, Star, Store } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ProsePage } from '@/components/static/prose-page';
import { Button } from '@/components/ui/button';
import { pageOpenGraph } from '@/lib/seo';

const description =
  'Barber Booking helps customers find a good barber nearby and helps barbershops fill their chairs.';

export const metadata: Metadata = {
  title: 'About',
  description,
  alternates: { canonical: '/about' },
  openGraph: pageOpenGraph('About Barber Booking', description, '/about'),
};

const STEPS = [
  {
    icon: Search,
    title: 'Find a shop',
    text: 'Search by city, area or service and compare prices.',
  },
  { icon: CalendarCheck, title: 'Pick a time', text: 'See real free slots and book in a minute.' },
  { icon: Star, title: 'Rate the visit', text: 'Leave a review after your cut to help others.' },
];

/** `/about` (task 11.4). Static, prerendered at build. */
export default function AboutPage() {
  return (
    <ProsePage title="About Barber Booking" intro={description}>
      <section aria-labelledby="audiences" className="!gap-4">
        <h2 id="audiences">Who it is for</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
            <Scissors aria-hidden="true" className="size-6 text-brand" />
            <h3 className="font-heading text-lg font-semibold">Customers</h3>
            <p className="text-muted-foreground">
              Browse approved shops, see services, prices, staff and open hours, then book a slot
              that suits you. Cancel or reschedule from your account.
            </p>
          </div>
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-5 shadow-sm">
            <Store aria-hidden="true" className="size-6 text-brand" />
            <h3 className="font-heading text-lg font-semibold">Barbers</h3>
            <p className="text-muted-foreground">
              List your shop for free, set your hours and services, and manage bookings and walk-ins
              from one calendar.
            </p>
          </div>
        </div>
      </section>
      <section aria-labelledby="how">
        <h2 id="how">How booking works</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex flex-col gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <Icon aria-hidden="true" className="size-5 text-brand" />
                {i + 1}. {title}
              </span>
              <span className="text-muted-foreground">{text}</span>
            </li>
          ))}
        </ol>
      </section>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild className="h-11 bg-brand text-brand-foreground hover:bg-brand/90">
          <Link href="/shops">Find a barber</Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link href="/register?role=barber">Become a partner</Link>
        </Button>
      </div>
    </ProsePage>
  );
}
