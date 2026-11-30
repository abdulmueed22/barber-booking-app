'use client';

import { RouteError } from '@/components/states/route-error';

/** Error boundary of the public pages (task 11.1). */
export default function PublicError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/" homeLabel="Go home" />;
}
