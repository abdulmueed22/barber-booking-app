import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { HelpCentre, HelpCentreSkeleton } from '@/components/help/help-centre';
import { getHelpDocs } from '@/lib/public-api';

export const metadata: Metadata = {
  title: 'Help centre',
  description: 'Answers about booking, cancelling, reviews, accounts and listing your barber shop.',
  alternates: { canonical: '/help' },
};

async function HelpDocs() {
  await connection();
  let docs;
  try {
    docs = await getHelpDocs();
  } catch {
    docs = null;
  }
  return <HelpCentre docs={docs} />;
}

/** The help centre (task 10.7). Same knowledge-base text the chatbot answers from. */
export default function HelpPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Help centre
        </h1>
        <p className="text-muted-foreground">
          Answers about booking, cancelling, reviews, your account and listing a shop.
        </p>
      </div>
      <Suspense fallback={<HelpCentreSkeleton />}>
        <HelpDocs />
      </Suspense>
      <p className="text-sm text-muted-foreground">
        See also our{' '}
        <Link href="/terms" className="font-medium text-brand underline-offset-4 hover:underline">
          Terms of use
        </Link>{' '}
        and{' '}
        <Link href="/privacy" className="font-medium text-brand underline-offset-4 hover:underline">
          Privacy policy
        </Link>
        .
      </p>
    </main>
  );
}
