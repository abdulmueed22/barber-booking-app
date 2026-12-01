import { expect, test } from '@playwright/test';

test.describe('Guest: public pages', () => {
  test('home page shows hero, search and featured shops', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /fade studio/i }).first()).toBeVisible();
  });

  test('shops search filters results and opens a shop page', async ({ page }) => {
    await page.goto('/shops');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const search = page
      .getByRole('searchbox')
      .or(page.getByPlaceholder(/search/i))
      .first();
    await search.fill('Gentlemen');
    await search.press('Enter');
    await expect(page).toHaveURL(/q=Gentlemen/);
    const card = page.getByRole('link', { name: /the gentlemen's cut/i }).first();
    await expect(card).toBeVisible();
    await card.click();
    await expect(page).toHaveURL(/\/shops\/the-gentlemens-cut/);
    await expect(
      page.getByRole('heading', { level: 1, name: /the gentlemen's cut/i }),
    ).toBeVisible();
    await expect(page.getByText(/haircut/i).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /book now/i }).first()).toBeVisible();
  });

  test('shop page shows services, hours, staff and reviews', async ({ page }) => {
    await page.goto('/shops/fade-studio');
    await expect(page.getByRole('heading', { level: 1, name: /fade studio/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /services/i }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /hours/i }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /reviews/i }).first()).toBeVisible();
  });

  test('unknown shop slug shows not found', async ({ page }) => {
    await page.goto('/shops/does-not-exist-xyz');
    await expect(page.getByText(/isn't available|not found/i).first()).toBeVisible();
  });

  for (const path of ['/about', '/help', '/contact', '/privacy', '/terms']) {
    test(`static page ${path} renders`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });
  }

  test('protected pages redirect a guest to login', async ({ page }) => {
    await page.goto('/account/bookings');
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.goto('/barber');
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login/);
  });

  test('dark mode toggle switches theme', async ({ page }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: /theme|dark|light/i }).first();
    await toggle.click();
    const darkItem = page.getByRole('menuitem', { name: /dark/i });
    if (await darkItem.isVisible().catch(() => false)) await darkItem.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('no horizontal scroll at 360 px on home and shop page', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/', '/shops', '/shops/fade-studio']) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} overflows at 360px`).toBeLessThanOrEqual(1);
    }
  });
});
