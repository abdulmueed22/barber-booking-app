'use client';

import { RouteError } from '@/components/states/route-error';

/** Error boundary of the admin pages (task 11.1). */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/admin" homeLabel="Admin home" />;
}
