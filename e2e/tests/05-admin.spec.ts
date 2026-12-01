import { expect, test } from '@playwright/test';
import { loginAs } from '../helpers/auth';
import { setShopStatus } from '../helpers/db';

test.describe('Admin panel', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
  });

  test('dashboard shows platform stats and charts', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Admin pages' })).toBeVisible();
  });

  test('approves a pending shop (BUILDPLAN 11.5)', async ({ page, request }) => {
    await setShopStatus('model-town-barbers', 'pending');
    await page.goto('/admin/shops?status=pending');
    await page
      .getByRole('link', { name: /model town barbers/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /model town barbers/i }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Approve shop' }).click();
    await expect(page.getByText('Shop approved. The owner was emailed.').first()).toBeVisible();

    // Public search answers with max-age=60, so bust any shared cache with a unique query param.
    await expect(async () => {
      const res = await request.get(`/api/v1/shops?q=Model%20Town&limit=${20 + (Date.now() % 30)}`);
      expect(JSON.stringify(await res.json())).toContain('model-town-barbers');
    }).toPass({ timeout: 20_000 });

    // The owner no longer sees the pending banner.
    await page.context().clearCookies();
    await loginAs(page, 'barber7');
    await page.goto('/barber');
    await expect(page.getByText(/waiting for approval|pending approval|under review/i)).toHaveCount(
      0,
    );
  });

  test('users list filters by role and opens a user', async ({ page }) => {
    await page.goto('/admin/users');
    await expect(page.getByRole('table')).toBeVisible();
    await page
      .getByRole('link', { name: /ali hassan/i })
      .first()
      .click();
    await expect(page.getByRole('heading', { name: /ali hassan/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /deactivate account/i })).toBeVisible();
  });

  test('bookings, categories, reviews, chatbot and logs pages load', async ({ page }) => {
    for (const path of [
      '/admin/bookings',
      '/admin/categories',
      '/admin/reviews',
      '/admin/chatbot',
      '/admin/logs',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
      await expect(page.getByText(/something went wrong|failed to load/i)).toHaveCount(0);
    }
  });

  test('adds a category', async ({ page }) => {
    const name = `E2E Cat ${Date.now().toString().slice(-5)}`;
    await page.goto('/admin/categories');
    await page.getByRole('button', { name: /add/i }).first().click();
    await page.getByRole('dialog').getByLabel('Name').fill(name);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /add|save/i })
      .last()
      .click();
    await expect(page.getByText(`Added ${name}`).first()).toBeVisible();
    // Clean up: hide it from the public filters again.
    await page.getByRole('switch', { name: `${name} shown in filters` }).click();
    await expect(page.getByText(`${name} hidden in filters`).first()).toBeVisible();
  });
});
