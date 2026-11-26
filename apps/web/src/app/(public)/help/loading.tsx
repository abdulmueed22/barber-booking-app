import { HelpCentreSkeleton } from '@/components/help/help-centre';

export default function HelpLoading() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:py-12">
      <HelpCentreSkeleton />
    </main>
  );
}
