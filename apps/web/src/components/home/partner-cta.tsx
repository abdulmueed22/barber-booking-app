import { Store } from 'lucide-react';
import Link from 'next/link';

export function PartnerCta() {
  return (
    <section aria-labelledby="partner-heading" className="mx-auto w-full max-w-6xl px-4 pb-16">
      <div className="flex flex-col items-start gap-5 rounded-xl bg-secondary p-6 text-secondary-foreground shadow-sm sm:p-10 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <Store aria-hidden="true" className="mt-1 size-8 shrink-0" />
          <div>
            <h2 id="partner-heading" className="font-heading text-2xl font-semibold">
              Own a barbershop?
            </h2>
            <p className="mt-1 opacity-90">List your shop for free and take bookings online.</p>
          </div>
        </div>
        <Link
          href="/register?role=barber"
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brand px-6 font-medium text-brand-foreground shadow-sm transition-colors duration-200 hover:bg-brand/90 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none"
        >
          Become a partner
        </Link>
      </div>
    </section>
  );
}
