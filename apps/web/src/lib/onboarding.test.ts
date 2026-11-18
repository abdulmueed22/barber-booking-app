import type { MyShop } from '@barber/shared';
import { describe, expect, it } from 'vitest';
import { maxAllowedStep, onboardingStep } from './onboarding';

function shop(overrides: Partial<MyShop> = {}): MyShop {
  return {
    id: 's1',
    slug: 'royal-cuts',
    name: 'Royal Cuts',
    description: null,
    phone: '03001234567',
    address: '5 Mall Road',
    city: 'Lahore',
    area: null,
    lat: 31.5,
    lng: 74.3,
    logoUrl: null,
    coverUrl: null,
    status: 'pending',
    rejectReason: null,
    submittedAt: null,
    approvedAt: null,
    autoConfirm: false,
    minNoticeMin: 60,
    maxDaysAhead: 30,
    timezone: 'Asia/Karachi',
    avgRating: 0,
    reviewCount: 0,
    hours: [],
    photos: [],
    counts: { activeServices: 0, activeStaff: 1 },
    ...overrides,
  };
}

describe('onboardingStep', () => {
  it('no shop is step 1', () => {
    expect(onboardingStep(null)).toBe(1);
  });

  it('shop without pin is step 2', () => {
    expect(onboardingStep(shop({ lat: null, lng: null }))).toBe(2);
    expect(onboardingStep(shop({ address: null }))).toBe(2);
  });

  it('shop with pin and no services is step 3', () => {
    expect(onboardingStep(shop())).toBe(3);
  });

  it('saved hours move a shop without services to step 4', () => {
    expect(onboardingStep(shop(), true)).toBe(4);
  });

  it('shop with services is step 5', () => {
    expect(onboardingStep(shop({ counts: { activeServices: 2, activeStaff: 1 } }))).toBe(5);
  });

  it('submitted shop returns done', () => {
    expect(onboardingStep(shop({ submittedAt: '2026-11-18T10:00:00.000Z' }))).toBe('done');
  });

  it('step 5 also unlocks the submit step', () => {
    expect(maxAllowedStep(5)).toBe(6);
    expect(maxAllowedStep(3)).toBe(3);
  });
});
