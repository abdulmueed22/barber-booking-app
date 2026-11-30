import { randomUUID } from 'node:crypto';
import type { UserRole } from '@barber/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { codeOf } from '../../test/http';
import { testApp } from '../../test/shops';
import { cookieFor } from '../../test/users';

/**
 * Phase 3 review (carry-over 11.8 h): every barber-only route answers 401 without a session and 403 for the
 * customer and admin roles. The role check runs before any validation or database work, so no DB is needed.
 */
const ID = randomUUID();
const ROUTES: [method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string][] = [
  ['post', '/api/v1/barber/shop'],
  ['get', '/api/v1/barber/shop'],
  ['patch', '/api/v1/barber/shop'],
  ['post', '/api/v1/barber/shop/submit'],
  ['put', '/api/v1/barber/shop/logo'],
  ['delete', '/api/v1/barber/shop/logo'],
  ['put', '/api/v1/barber/shop/cover'],
  ['delete', '/api/v1/barber/shop/cover'],
  ['post', '/api/v1/barber/shop/photos'],
  ['put', '/api/v1/barber/shop/photos/order'],
  ['delete', `/api/v1/barber/shop/photos/${ID}`],
  ['get', '/api/v1/barber/shop/hours'],
  ['put', '/api/v1/barber/shop/hours'],
  ['get', '/api/v1/barber/time-off'],
  ['post', '/api/v1/barber/time-off'],
  ['delete', `/api/v1/barber/time-off/${ID}`],
  ['get', '/api/v1/barber/services'],
  ['post', '/api/v1/barber/services'],
  ['put', '/api/v1/barber/services/order'],
  ['patch', `/api/v1/barber/services/${ID}`],
  ['delete', `/api/v1/barber/services/${ID}`],
  ['get', '/api/v1/barber/staff'],
  ['post', '/api/v1/barber/staff'],
  ['patch', `/api/v1/barber/staff/${ID}`],
  ['delete', `/api/v1/barber/staff/${ID}`],
  ['get', '/api/v1/barber/bookings'],
  ['get', '/api/v1/barber/bookings/calendar'],
  ['post', '/api/v1/barber/bookings/walk-in'],
  ['get', `/api/v1/barber/bookings/${ID}`],
  ['post', `/api/v1/barber/bookings/${ID}/confirm`],
  ['post', `/api/v1/barber/bookings/${ID}/complete`],
  ['post', `/api/v1/barber/bookings/${ID}/no-show`],
  ['post', `/api/v1/barber/bookings/${ID}/cancel`],
  ['get', '/api/v1/barber/dashboard'],
  ['get', '/api/v1/barber/reviews'],
  ['post', `/api/v1/barber/reviews/${ID}/reply`],
  ['patch', `/api/v1/barber/reviews/${ID}/reply`],
  ['post', '/api/v1/uploads/signature'],
  ['get', '/api/v1/geocode?q=Lahore'],
];

describe('barber-only routes: role checks', () => {
  const app = testApp();

  it.each(ROUTES)('%s %s → 401 without a session', async (method, path) => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
  });

  it.each(
    ROUTES.flatMap(([method, path]) =>
      (['customer', 'admin'] as UserRole[]).map((role) => [role, method, path] as const),
    ),
  )('%s: %s %s → 403 FORBIDDEN', async (role, method, path) => {
    const res = await request(app)
      [method](path)
      .set('Cookie', cookieFor({ id: randomUUID(), role }));
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('FORBIDDEN');
  });
});
