import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import { adminLogs } from '../../db/schema';
import { runDbTests } from '../../test/db';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { logAdminAction } from './audit';

const PREFIX = 'test+audit-';

describe.skipIf(!runDbTests)('logAdminAction (real database)', () => {
  let admin: TestUser;

  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Audit Admin');
  });

  afterAll(async () => {
    await db.delete(adminLogs).where(eq(adminLogs.adminId, admin.id));
    await deleteTestUsers(PREFIX);
    await pool.end();
  });

  const rowsFor = () => db.select().from(adminLogs).where(eq(adminLogs.adminId, admin.id));

  it('writes one row inside the transaction', async () => {
    await db.transaction(async (tx) => {
      await logAdminAction(tx, {
        adminId: admin.id,
        action: 'user.deactivate',
        targetType: 'user',
        targetId: admin.id,
        label: 'someone@example.com',
        details: { reason: 'Spam account' },
      });
    });
    const rows = await rowsFor();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      action: 'user.deactivate',
      targetType: 'user',
      targetId: admin.id,
    });
  });

  it('rolled back transaction leaves no row', async () => {
    const before = (await rowsFor()).length;
    await expect(
      db.transaction(async (tx) => {
        await logAdminAction(tx, {
          adminId: admin.id,
          action: 'shop.approve',
          targetType: 'shop',
          targetId: null,
          label: 'Rolled back',
        });
        throw new Error('change failed');
      }),
    ).rejects.toThrow('change failed');
    expect(await rowsFor()).toHaveLength(before);
  });

  it('stores label in details and clips long labels', async () => {
    await db.transaction(async (tx) => {
      await logAdminAction(tx, {
        adminId: admin.id,
        action: 'city.create',
        targetType: 'city',
        targetId: null,
        label: 'x'.repeat(300),
        details: { name: 'Multan' },
      });
    });
    const [row] = (await rowsFor()).filter((r) => r.action === 'city.create');
    expect(row?.details).toMatchObject({ name: 'Multan' });
    expect(String(row?.details.label)).toHaveLength(200);
  });
});
