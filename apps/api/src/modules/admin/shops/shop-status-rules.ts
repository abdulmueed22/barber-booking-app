import type { AdminAction, ShopStatus } from '@barber/shared';

/** The four admin shop actions (spec 9.2 transition table). This file is the only place they are defined. */
export const SHOP_ACTIONS = ['approve', 'reject', 'suspend', 'reactivate'] as const;
export type ShopAction = (typeof SHOP_ACTIONS)[number];

type Rule = {
  from: ShopStatus;
  to: ShopStatus;
  /** Approve and reject need a submitted shop: a draft is still in the onboarding wizard. */
  needsSubmitted: boolean;
  log: AdminAction;
};

export const SHOP_RULES: Record<ShopAction, Rule> = {
  approve: { from: 'pending', to: 'approved', needsSubmitted: true, log: 'shop.approve' },
  reject: { from: 'pending', to: 'rejected', needsSubmitted: true, log: 'shop.reject' },
  suspend: { from: 'approved', to: 'suspended', needsSubmitted: false, log: 'shop.suspend' },
  reactivate: { from: 'suspended', to: 'approved', needsSubmitted: false, log: 'shop.reactivate' },
};

export type ShopState = { status: ShopStatus; submittedAt: Date | string | null };

export const isDraft = (s: ShopState) => s.status === 'pending' && s.submittedAt === null;

/** Why an action is not allowed on a shop now, or null when it is. */
export function shopActionBlock(
  action: ShopAction,
  shop: ShopState,
): 'SHOP_NOT_SUBMITTED' | 'INVALID_SHOP_STATUS' | null {
  const rule = SHOP_RULES[action];
  if (shop.status !== rule.from) return 'INVALID_SHOP_STATUS';
  if (rule.needsSubmitted && isDraft(shop)) return 'SHOP_NOT_SUBMITTED';
  return null;
}

/** The actions allowed now, for the UI. */
export function allowedShopActions(shop: ShopState): ShopAction[] {
  return SHOP_ACTIONS.filter((a) => shopActionBlock(a, shop) === null);
}
