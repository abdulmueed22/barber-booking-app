import type { Metadata } from 'next';
import { ProfileView } from '@/components/account/profile-view';

export const metadata: Metadata = { title: 'Profile', robots: { index: false } };

/** Customer profile (task 11.7): name, phone, password. proxy.ts allows customers only. */
export default function ProfilePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <h1 className="font-heading text-3xl font-semibold">Profile</h1>
      <ProfileView />
    </main>
  );
}
