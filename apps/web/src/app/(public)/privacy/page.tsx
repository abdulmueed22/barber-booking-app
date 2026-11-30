import type { Metadata } from 'next';
import Link from 'next/link';
import { ProsePage, type TocItem } from '@/components/static/prose-page';
import { LEGAL_UPDATED, SUPPORT_EMAIL } from '@/lib/site';
import { pageOpenGraph } from '@/lib/seo';

const description = 'What data Barber Booking keeps, why, and who processes it.';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description,
  alternates: { canonical: '/privacy' },
  openGraph: pageOpenGraph('Privacy policy · Barber Booking', description, '/privacy'),
};

const TOC: TocItem[] = [
  { id: 'data', label: 'Data we keep' },
  { id: 'cookies', label: 'Cookies' },
  { id: 'processors', label: 'Services we use' },
  { id: 'retention', label: 'How long we keep it' },
  { id: 'rights', label: 'Your choices' },
];

/** `/privacy` (task 11.4). Template text for a demo project; it lists what the app really stores. */
export default function PrivacyPage() {
  return (
    <ProsePage
      title="Privacy policy"
      intro={description}
      updated={LEGAL_UPDATED}
      demoNotice
      toc={TOC}
    >
      <section aria-labelledby="data">
        <h2 id="data">Data we keep</h2>
        <ul>
          <li>
            Account: name, email, phone, role and a hashed password (never the password itself).
          </li>
          <li>Bookings: shop, services, staff, time, status and any cancellation reason.</li>
          <li>Reviews, replies and reports you write.</li>
          <li>
            Chat: the questions you ask the assistant and its answers, kept so admins can improve
            it. Do not share private details in the chat.
          </li>
          <li>Shops: the details, photos and hours an owner enters.</li>
        </ul>
      </section>
      <section aria-labelledby="cookies">
        <h2 id="cookies">Cookies</h2>
        <p>
          We use two session cookies, <code>access_token</code> and <code>refresh_token</code>, to
          keep you signed in. They are httpOnly, so page scripts cannot read them. Signing in with
          Google also sets a short-lived <code>oauth_state</code> cookie (10 minutes) that protects
          the sign-in from forgery. We use no advertising or tracking cookies. Your light or dark
          theme choice is kept in your browser&apos;s local storage.
        </p>
      </section>
      <section aria-labelledby="processors">
        <h2 id="processors">Services we use</h2>
        <ul>
          <li>Cloudinary stores shop photos.</li>
          <li>Google Gemini (and Groq as a backup) answer chat questions.</li>
          <li>
            Google, if you choose &quot;Continue with Google&quot;: we receive your name, email and
            profile picture, and keep the picture as your avatar.
          </li>
          <li>An email provider sends booking and account emails.</li>
          <li>Neon hosts the database; Vercel and Render host the app.</li>
        </ul>
      </section>
      <section aria-labelledby="retention">
        <h2 id="retention">How long we keep it</h2>
        <p>
          Account and booking data stay while your account exists. Sign-in, reset and verification
          links stop working when they expire. Database backups are kept for 7 days.
        </p>
      </section>
      <section aria-labelledby="rights">
        <h2 id="rights">Your choices</h2>
        <p>
          You can change your name and phone on your profile. To delete your account, email{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>; an admin deactivates it. See also
          the <Link href="/terms">Terms of use</Link>.
        </p>
      </section>
    </ProsePage>
  );
}
