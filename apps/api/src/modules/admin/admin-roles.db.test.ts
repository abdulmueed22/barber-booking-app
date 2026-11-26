import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../../db/client';
import { runDbTests } from '../../test/db';
import { codeOf } from '../../test/http';
import { testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+admin-roles-';
const ID = randomUUID();

type Method = 'get' | 'post' | 'patch' | 'delete';

/**
 * Every admin route of Phase 9 (spec 9.1 tests). Each must answer 401 without a session and 403 FORBIDDEN to
 * customers and barbers, and an admin's answer must never be cached.
 */
const ADMIN_ROUTES: readonly [Method, string][] = [
  ['get', '/api/v1/admin/shops'],
  ['get', `/api/v1/admin/shops/${ID}`],
  ['post', `/api/v1/admin/shops/${ID}/approve`],
  ['post', `/api/v1/admin/shops/${ID}/reject`],
  ['post', `/api/v1/admin/shops/${ID}/suspend`],
  ['post', `/api/v1/admin/shops/${ID}/reactivate`],
  ['get', '/api/v1/admin/users'],
  ['get', `/api/v1/admin/users/${ID}`],
  ['patch', `/api/v1/admin/users/${ID}`],
  ['get', '/api/v1/admin/reviews'],
  ['patch', `/api/v1/admin/reviews/${ID}`],
  ['get', '/api/v1/admin/photos'],
  ['patch', `/api/v1/admin/photos/${ID}`],
  ['get', '/api/v1/admin/stats'],
  ['get', '/api/v1/admin/bookings'],
  ['get', '/api/v1/admin/categories'],
  ['post', '/api/v1/admin/categories'],
  ['patch', `/api/v1/admin/categories/${ID}`],
  ['get', '/api/v1/admin/cities'],
  ['post', '/api/v1/admin/cities'],
  ['patch', `/api/v1/admin/cities/${ID}`],
  ['get', '/api/v1/admin/logs'],
  // Phase 10: chatbot knowledge base and logs.
  ['get', '/api/v1/admin/chatbot/kb'],
  ['post', '/api/v1/admin/chatbot/kb'],
  ['get', `/api/v1/admin/chatbot/kb/${ID}`],
  ['patch', `/api/v1/admin/chatbot/kb/${ID}`],
  ['post', `/api/v1/admin/chatbot/kb/${ID}/reindex`],
  ['delete', `/api/v1/admin/chatbot/kb/${ID}`],
  ['post', '/api/v1/admin/chatbot/reindex-shops'],
  ['get', '/api/v1/admin/chatbot/stats'],
  ['get', '/api/v1/admin/chatbot/logs'],
  ['get', `/api/v1/admin/chatbot/logs/${ID}`],
];

describe.skipIf(!runDbTests)('admin routes: roles (real database)', () => {
  let customer: TestUser;
  let barber: TestUser;
  let admin: TestUser;

  beforeAll(async () => {
    [customer, barber, admin] = await Promise.all([
      createTestUser(PREFIX, 'customer', 'Role Customer'),
      createTestUser(PREFIX, 'barber', 'Role Barber'),
      createTestUser(PREFIX, 'admin', 'Role Admin'),
    ]);
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  const app = testApp();

  it.each(ADMIN_ROUTES)('%s %s: 401 without a session', async (method, path) => {
    const res = await request(app)[method](path).send({});
    expect(res.status).toBe(401);
  });

  it.each(ADMIN_ROUTES)('%s %s: 403 FORBIDDEN for customer', async (method, path) => {
    const res = await request(app)[method](path).set('Cookie', customer.cookie).send({});
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('FORBIDDEN');
  });

  it.each(ADMIN_ROUTES)('%s %s: 403 FORBIDDEN for barber', async (method, path) => {
    const res = await request(app)[method](path).set('Cookie', barber.cookie).send({});
    expect(res.status).toBe(403);
    expect(codeOf(res)).toBe('FORBIDDEN');
  });

  it.each(ADMIN_ROUTES)('%s %s: admin answers are never cached', async (method, path) => {
    const res = await request(app)[method](path).set('Cookie', admin.cookie).send({});
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
