'use client';

import { RouteError } from '@/components/states/route-error';

/** Error boundary of the onboarding pages (task 11.1). */
export default function OnboardingError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} homeHref="/" homeLabel="Go home" />;
}
