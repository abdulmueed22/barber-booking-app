import Link from 'next/link';

const LINKS = [
  { href: '/shops', label: 'Find a barber' },
  { href: '/register?role=barber', label: 'Become a partner' },
  { href: '/login', label: 'Log in' },
];

const linkClass =
  'inline-flex min-h-11 cursor-pointer items-center rounded-sm transition-colors duration-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none';

/** Public footer. Only links to pages that exist (static pages come in 11.4). */
export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/"
          className={`${linkClass} font-heading text-lg font-semibold text-foreground`}
        >
          Barber Booking
        </Link>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={linkClass}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-sm">© 2026 Barber Booking</p>
      </div>
    </footer>
  );
}
