import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { KbPanel } from '@/components/admin/chatbot/kb-panel';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Chatbot' };

/** Chatbot knowledge base (task 10.4). */
export default function AdminChatbotPage() {
  return (
    <>
      <AdminPageHeader
        title="Chatbot"
        description="The chatbot answers from one knowledge-base file and the public details of approved shops."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <KbPanel />
      </Suspense>
    </>
  );
}
