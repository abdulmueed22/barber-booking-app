import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { ChatbotTabs } from '@/components/admin/chatbot/chatbot-tabs';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Chatbot' };

/** Chatbot knowledge base and chat logs (tasks 10.4, 10.8). */
export default function AdminChatbotPage() {
  return (
    <>
      <AdminPageHeader
        title="Chatbot"
        description="The chatbot answers from one knowledge-base file and the public details of approved shops."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <ChatbotTabs />
      </Suspense>
    </>
  );
}
