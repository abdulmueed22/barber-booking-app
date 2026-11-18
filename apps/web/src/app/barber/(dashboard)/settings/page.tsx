import type { Metadata } from 'next';
import { SettingsView } from '@/components/barber/dashboard-views';

export const metadata: Metadata = { title: 'Settings' };

export default function Page() {
  return <SettingsView />;
}
