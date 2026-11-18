import type { ApiErrorBody, GeocodeResult } from '@barber/shared';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { GeocodeUnavailableError, type Geocoder } from '../../lib/geocode';
import { runDbTests } from '../../test/db';
import { testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers } from '../../test/users';

const PREFIX = 'test+geocode-';
const errorOf = (res: { body: unknown }) => (res.body as ApiErrorBody).error;
const result: GeocodeResult = { lat: 31.52, lng: 74.35, displayName: 'Lahore, Pakistan' };
const okGeocoder: Geocoder = { search: () => Promise.resolve([result]) };
const downGeocoder: Geocoder = {
  search: () => Promise.reject(new GeocodeUnavailableError('down')),
};

describe.skipIf(!runDbTests)('GET /api/v1/geocode', () => {
  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('barber gets results', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    const res = await request(testApp({ geocoder: okGeocoder }))
      .get('/api/v1/geocode')
      .query({ q: 'Mall Road, Lahore' })
      .set('Cookie', user.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ results: [result] });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('400 for 2-char query', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    const res = await request(testApp({ geocoder: okGeocoder }))
      .get('/api/v1/geocode')
      .query({ q: 'ab' })
      .set('Cookie', user.cookie);
    expect(res.status).toBe(400);
    expect(errorOf(res).code).toBe('VALIDATION_ERROR');
  });

  it('401 without login', async () => {
    const res = await request(testApp({ geocoder: okGeocoder })).get('/api/v1/geocode?q=Lahore');
    expect(res.status).toBe(401);
  });

  it('403 for customer', async () => {
    const user = await createTestUser(PREFIX, 'customer');
    const res = await request(testApp({ geocoder: okGeocoder }))
      .get('/api/v1/geocode?q=Lahore')
      .set('Cookie', user.cookie);
    expect(res.status).toBe(403);
  });

  it('403 for admin', async () => {
    const user = await createTestUser(PREFIX, 'admin');
    const res = await request(testApp({ geocoder: okGeocoder }))
      .get('/api/v1/geocode?q=Lahore')
      .set('Cookie', user.cookie);
    expect(res.status).toBe(403);
  });

  it('503 when upstream fails', async () => {
    const user = await createTestUser(PREFIX, 'barber');
    const res = await request(testApp({ geocoder: downGeocoder }))
      .get('/api/v1/geocode?q=Lahore')
      .set('Cookie', user.cookie);
    expect(res.status).toBe(503);
    expect(errorOf(res).code).toBe('GEOCODE_UNAVAILABLE');
  });
});
