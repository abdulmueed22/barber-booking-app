import Link from 'next/link';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { LogoMark } from '@/components/layout/logo-mark';

const GROUPS = [
  {
    label: 'Product',
    links: [
      { href: '/shops', label: 'Find a barber' },
      { href: '/register?role=barber', label: 'Become a partner' },
      { href: '/help', label: 'Help' },
    ],
  },
  {
    label: 'Company',
    links: [
      { href: '/about', label: 'About' },
      { href: '/contact', label: 'Contact' },
      { href: '/terms', label: 'Terms' },
      { href: '/privacy', label: 'Privacy' },
    ],
  },
];

const linkClass =
  'inline-flex min-h-11 cursor-pointer items-center rounded-sm transition-colors duration-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none';

/** Public footer (task 11.4 adds the company pages). */
export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-background text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:justify-between">
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className={`${linkClass} gap-2 font-heading text-lg font-semibold text-foreground`}
          >
            <LogoMark size={32} className="border border-border" />
            Barber Booking
          </Link>
          <p className="text-sm">© 2026 Barber Booking</p>
          <ThemeToggle className="-ml-3 text-muted-foreground hover:text-foreground" />
        </div>
        <div className="grid grid-cols-2 gap-8">
          {GROUPS.map((group) => (
            <nav key={group.label} aria-label={group.label}>
              <p className="text-sm font-semibold text-foreground">{group.label}</p>
              <ul className="flex flex-col">
                {group.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className={linkClass}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
    </footer>
  );
}
