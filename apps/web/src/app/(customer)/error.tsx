'use client';

import { RouteError } from '@/components/states/route-error';

/** Error boundary of the customer pages (task 11.1). */
export default function CustomerError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <RouteError error={error} retry={retry} homeHref="/account/bookings" homeLabel="My bookings" />
  );
}
