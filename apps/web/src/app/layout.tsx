import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Inter, Playfair_Display } from 'next/font/google';
import { preconnect } from 'react-dom';
import { Providers } from '@/components/providers';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

const playfair = Playfair_Display({
  variable: '--font-playfair',
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Barber Booking', template: '%s · Barber Booking' },
  description: 'Book your next haircut.',
};

// Explicit props: the generated LayoutProps type only exists after `next dev`/`next build`,
// and CI typechecks a clean checkout before building.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Shop images come from Cloudinary: open the connection early (LCP on shop pages).
  preconnect('https://res.cloudinary.com');
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
