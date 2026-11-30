'use client';

import { RouteError } from '@/components/states/route-error';

/** Error boundary of the barber dashboard pages (task 11.1). */
export default function BarberError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/barber" homeLabel="Dashboard" />;
}
