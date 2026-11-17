import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_PASSWORD,
  SEED_REFUSED_MESSAGE,
  SeedRefusedError,
  assertSeedAllowed,
  seedPassword,
} from './guard';

describe('assertSeedAllowed', () => {
  it('refuses to run in production without SEED_ALLOW_RESET', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'production' })).toThrow(SeedRefusedError);
    expect(() => assertSeedAllowed({ NODE_ENV: 'production', SEED_ALLOW_RESET: 'yes' })).toThrow(
      SEED_REFUSED_MESSAGE,
    );
  });

  it('allows production with SEED_ALLOW_RESET=1', () => {
    expect(() =>
      assertSeedAllowed({ NODE_ENV: 'production', SEED_ALLOW_RESET: '1' }),
    ).not.toThrow();
  });

  it('allows development and test', () => {
    expect(() => assertSeedAllowed({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertSeedAllowed({ NODE_ENV: 'test' })).not.toThrow();
    expect(() => assertSeedAllowed({})).not.toThrow();
  });
});

describe('seedPassword', () => {
  it('uses SEED_DEMO_PASSWORD when set, otherwise the demo default', () => {
    expect(seedPassword({ SEED_DEMO_PASSWORD: 'Other@123' })).toBe('Other@123');
    expect(seedPassword({ SEED_DEMO_PASSWORD: '  ' })).toBe(DEFAULT_DEMO_PASSWORD);
    expect(seedPassword({})).toBe(DEFAULT_DEMO_PASSWORD);
  });
});
