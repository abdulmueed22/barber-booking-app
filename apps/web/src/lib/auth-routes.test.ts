import { describe, expect, it } from 'vitest';
import { homeFor, isGuestOnly, postAuthTarget, requiredRoleFor, safeNext } from './auth-routes';

describe('homeFor', () => {
  it('homeFor maps each role', () => {
    expect(homeFor('customer')).toBe('/');
    expect(homeFor('barber')).toBe('/barber');
    expect(homeFor('admin')).toBe('/admin');
  });
});

describe('safeNext', () => {
  it('accepts same-site paths with a query string', () => {
    expect(safeNext('/book/fade-studio?service=1')).toBe('/book/fade-studio?service=1');
    expect(safeNext('/account')).toBe('/account');
  });

  it('safeNext rejects //evil.com, https://evil.com, /\\evil and /login', () => {
    for (const value of ['//evil.com', 'https://evil.com', '/\\evil', '/login', '/register?x=1']) {
      expect(safeNext(value), value).toBeNull();
    }
  });

  it('rejects empty values and control characters', () => {
    expect(safeNext(null)).toBeNull();
    expect(safeNext('')).toBeNull();
    expect(safeNext('/\t/evil.com')).toBeNull();
  });
});

describe('requiredRoleFor', () => {
  it('requiredRoleFor maps each prefix and returns null for public paths', () => {
    expect(requiredRoleFor('/account')).toBe('customer');
    expect(requiredRoleFor('/account/bookings/1')).toBe('customer');
    expect(requiredRoleFor('/book/fade-studio')).toBe('customer');
    expect(requiredRoleFor('/barber')).toBe('barber');
    expect(requiredRoleFor('/barber/shop')).toBe('barber');
    expect(requiredRoleFor('/admin/users')).toBe('admin');
    expect(requiredRoleFor('/')).toBeNull();
    expect(requiredRoleFor('/shops/fade-studio')).toBeNull();
  });

  it('does not match /barbershop or /administrator', () => {
    expect(requiredRoleFor('/barbershop')).toBeNull();
    expect(requiredRoleFor('/administrator')).toBeNull();
    expect(requiredRoleFor('/bookings')).toBeNull();
  });

  it('isGuestOnly matches /login and /register only', () => {
    expect(isGuestOnly('/login')).toBe(true);
    expect(isGuestOnly('/register')).toBe(true);
    expect(isGuestOnly('/loginx')).toBe(false);
  });
});

describe('postAuthTarget', () => {
  it('uses next when the role may open it', () => {
    expect(postAuthTarget('/account/bookings', 'customer')).toBe('/account/bookings');
    expect(postAuthTarget('/shops', 'barber')).toBe('/shops');
  });

  it('falls back to the role home for a forbidden or unsafe next', () => {
    expect(postAuthTarget('/admin', 'customer')).toBe('/');
    expect(postAuthTarget('//evil.com', 'barber')).toBe('/barber');
    expect(postAuthTarget(null, 'admin')).toBe('/admin');
  });
});
