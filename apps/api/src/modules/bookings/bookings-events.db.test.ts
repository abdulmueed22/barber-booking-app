import { randomUUID } from 'node:crypto';
import { fromZonedTime } from 'date-fns-tz';
import pino from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { MemoryEmailSender, type EmailSender } from '../../lib/email';
import { runDbTests } from '../../test/db';
import { createPublicShop, testApp, type PublicShopFixture } from '../../test/shops';
import { createTestUser, deleteTestUsers } from '../../test/users';
import { createNotifier } from '../notifications/notifier';

/** Task 8.2 wiring: the real notifier behind `POST /bookings`, sending after commit without blocking. */

const PREFIX = 'test+bookevents-';
const CITY = `Eventville ${randomUUID().slice(0, 8)}`;
const TZ = 'Asia/Karachi';
// 2030-01-07 is a Monday; the shop opens Mon–Sat 10:00–20:00.
const NOW = fromZonedTime('2030-01-06T08:00:00', TZ);
const at = (hhmm: string) => fromZonedTime(`2030-01-07T${hhmm}:00`, TZ).toISOString();

let shop: PublicShopFixture;
const silent = pino({ level: 'silent' });

function appWith(email: EmailSender) {
  const notifier = createNotifier({ db, email, appUrl: 'http://localhost:3000', logger: silent });
  const app = testApp({ now: () => NOW, bookingEvents: notifier.bookingEvents });
  return { app, notifier };
}

describe.skipIf(!runDbTests)('booking events wiring (real database)', () => {
  beforeAll(async () => {
    shop = await createPublicShop(PREFIX, { name: 'Event Cuts', city: CITY });
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  it('POST /bookings answers 201 while a never-resolving sender is pending', async () => {
    const customer = await createTestUser(PREFIX, 'customer', 'Patient Customer');
    let calls = 0;
    const hanging: EmailSender = {
      send: () => {
        calls += 1;
        return new Promise<void>(() => {});
      },
    };
    const { app } = appWith(hanging);

    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', customer.cookie)
      .send({ shopId: shop.shop.id, serviceIds: [shop.serviceIds[0]!], startsAt: at('12:00') })
      .timeout(10_000);

    expect(res.status).toBe(201);
    // The job may or may not have reached the sender yet; either way the request did not wait for it.
    expect(calls).toBeLessThanOrEqual(2);
  });

  it('the memory sender holds both emails after drain()', async () => {
    const customer = await createTestUser(PREFIX, 'customer', 'Happy Customer');
    const sender = new MemoryEmailSender();
    const { app, notifier } = appWith(sender);

    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Cookie', customer.cookie)
      .send({ shopId: shop.shop.id, serviceIds: [shop.serviceIds[0]!], startsAt: at('14:00') });
    expect(res.status).toBe(201);
    await notifier.drain();

    expect(sender.sent.map((m) => m.to).sort()).toEqual([customer.email, shop.user.email].sort());
  });
});
