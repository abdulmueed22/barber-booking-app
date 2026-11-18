import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BarberShell } from '@/components/barber/barber-shell';

export const metadata: Metadata = {
  title: { template: '%s · Barber dashboard', default: 'Barber dashboard' },
  robots: { index: false },
};

/** Sidebar layout of every barber page except the onboarding wizard (task 3.9). */
export default function BarberDashboardLayout({ children }: { children: ReactNode }) {
  return <BarberShell>{children}</BarberShell>;
}
