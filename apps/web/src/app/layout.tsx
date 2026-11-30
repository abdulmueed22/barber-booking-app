import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { Inter, Playfair_Display } from 'next/font/google';
import { preconnect } from 'react-dom';
import { ChatBoundary } from '@/components/chat/chat-boundary';
import { ChatWidget } from '@/components/chat/chat-widget';
import { Providers } from '@/components/providers';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import { siteUrl } from '@/lib/site-url';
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
  metadataBase: new URL(siteUrl()),
  title: { default: 'Barber Booking', template: '%s · Barber Booking' },
  description: 'Book your next haircut.',
  openGraph: {
    siteName: 'Barber Booking',
    type: 'website',
    locale: 'en_PK',
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: { card: 'summary_large_image' },
};

// Explicit props: the generated LayoutProps type only exists after `next dev`/`next build`,
// and CI typechecks a clean checkout before building.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Shop images come from Cloudinary: open the connection early (LCP on shop pages).
  preconnect('https://res.cloudinary.com');
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers>
          {children}
          {/* Phase 10: the chatbot on every public and customer page. It reads the pathname, so it streams in
              after the prerendered shell (Cache Components) instead of blocking it. */}
          <ChatBoundary>
            <Suspense fallback={null}>
              <ChatWidget />
            </Suspense>
          </ChatBoundary>
        </Providers>
      </body>
    </html>
  );
}
