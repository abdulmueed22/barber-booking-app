import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';

export const metadata: Metadata = {
  title: { template: '%s · Admin', default: 'Admin panel' },
  robots: { index: false },
};

/** Sidebar layout of every admin page (task 9.1). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
