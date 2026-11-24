import { SHOP_STATUSES, type ShopStatus } from '@barber/shared';
import { describe, expect, it } from 'vitest';
import {
  allowedShopActions,
  isDraft,
  SHOP_ACTIONS,
  shopActionBlock,
  type ShopAction,
} from './shop-status-rules';

const submitted = new Date('2026-11-01T00:00:00Z');

/** Expected answer for every action × status on a submitted shop. */
const ALLOWED: Record<ShopAction, ShopStatus[]> = {
  approve: ['pending'],
  reject: ['pending'],
  suspend: ['approved'],
  reactivate: ['suspended'],
};

describe('shop status rules', () => {
  for (const action of SHOP_ACTIONS) {
    for (const status of SHOP_STATUSES) {
      const ok = ALLOWED[action].includes(status);
      it(`${action} on a submitted ${status} shop is ${ok ? 'allowed' : 'INVALID_SHOP_STATUS'}`, () => {
        expect(shopActionBlock(action, { status, submittedAt: submitted })).toBe(
          ok ? null : 'INVALID_SHOP_STATUS',
        );
      });
    }
  }

  it('approve and reject a draft → SHOP_NOT_SUBMITTED', () => {
    const draft = { status: 'pending' as const, submittedAt: null };
    expect(isDraft(draft)).toBe(true);
    expect(shopActionBlock('approve', draft)).toBe('SHOP_NOT_SUBMITTED');
    expect(shopActionBlock('reject', draft)).toBe('SHOP_NOT_SUBMITTED');
    expect(allowedShopActions(draft)).toEqual([]);
  });

  it('a rejected shop with an old submitted_at is not a draft', () => {
    expect(isDraft({ status: 'rejected', submittedAt: submitted })).toBe(false);
  });

  it('lists the allowed actions per status', () => {
    expect(allowedShopActions({ status: 'pending', submittedAt: submitted })).toEqual([
      'approve',
      'reject',
    ]);
    expect(allowedShopActions({ status: 'approved', submittedAt: submitted })).toEqual(['suspend']);
    expect(allowedShopActions({ status: 'suspended', submittedAt: submitted })).toEqual([
      'reactivate',
    ]);
    expect(allowedShopActions({ status: 'rejected', submittedAt: submitted })).toEqual([]);
  });
});
