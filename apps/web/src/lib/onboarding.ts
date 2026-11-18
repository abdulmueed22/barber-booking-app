import type { MyShop, ShopRequiredItem } from '@barber/shared';

export const ONBOARDING_STEPS = [
  { step: 1, label: 'Details' },
  { step: 2, label: 'Address' },
  { step: 3, label: 'Hours' },
  { step: 4, label: 'Services' },
  { step: 5, label: 'Photos' },
  { step: 6, label: 'Submit' },
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]['step'];

/**
 * The first step the barber still has to do, or 'done' once the shop is submitted.
 * Default hours exist from the start, so "hours done" is remembered separately (`hoursSaved`):
 * a shop with an active service is past step 3 anyway.
 */
export function onboardingStep(shop: MyShop | null, hoursSaved = false): OnboardingStep | 'done' {
  if (!shop) return 1;
  if (shop.submittedAt) return 'done';
  if (!shop.address || !shop.city || shop.lat === null || shop.lng === null) return 2;
  if (shop.counts.activeServices === 0) return hoursSaved ? 4 : 3;
  return 5;
}

/** Highest step the barber may open. Photos are optional, so step 5 also unlocks step 6. */
export function maxAllowedStep(first: OnboardingStep): OnboardingStep {
  return first === 5 ? 6 : first;
}

/** Where to fix each item the submit check can report. */
export const MISSING_ITEM_STEP: Record<ShopRequiredItem, { step: OnboardingStep; label: string }> =
  {
    phone: { step: 1, label: 'Add a shop phone number' },
    address: { step: 2, label: 'Add the street address' },
    city: { step: 2, label: 'Add the city' },
    location: { step: 2, label: 'Set the location on the map' },
    hours: { step: 3, label: 'Open on at least one day' },
    services: { step: 4, label: 'Add a visible service that a barber offers' },
  };

const hoursKey = (shopId: string) => `onboarding:hours-saved:${shopId}`;

/** sessionStorage can throw (private mode, blocked storage); the wizard still works without it. */
export function readHoursSaved(shopId: string | undefined): boolean {
  if (!shopId) return false;
  try {
    return window.sessionStorage.getItem(hoursKey(shopId)) === '1';
  } catch {
    return false;
  }
}

export function writeHoursSaved(shopId: string): void {
  try {
    window.sessionStorage.setItem(hoursKey(shopId), '1');
  } catch {
    // Ignore: the barber just lands on the hours step again after a reload.
  }
}
