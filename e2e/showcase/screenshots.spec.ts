import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { loginAs, type Account } from '../helpers/auth';

/**
 * Full-page screenshots for the README, saved to e2e/screenshots.
 * Run: npm run e2e:screenshots
 */
const OUT = path.resolve(__dirname, '../screenshots');

test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, video: 'off' });

async function settle(page: Page) {
  await page.waitForLoadState('load');
  // Let lazy images and the map load before the full-page capture.
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  // Wait for data: no loading skeletons left.
  await expect(page.locator('[data-slot="skeleton"]'))
    .toHaveCount(0, { timeout: 20_000 })
    .catch(() => {});
  await page.waitForTimeout(1200);
}

async function shot(page: Page, name: string, fullPage = true) {
  await settle(page);
  const viewport = page.viewportSize()!;
  if (fullPage) {
    // Grow the viewport to the page height instead of fullPage, so fixed sidebars span the whole image.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({
      width: viewport.width,
      height: Math.max(viewport.height, height),
    });
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`), animations: 'disabled' });
  await page.setViewportSize(viewport);
}

async function as(page: Page, who: Account) {
  await page.context().clearCookies();
  await loginAs(page, who);
}

const IMAGES = path.resolve(__dirname, '../../images');
const COVERS = [
  'istockphoto-1973194125-1024x1024.jpg',
  'istockphoto-1973194130-1024x1024.jpg',
  'istockphoto-640274128-1024x1024.jpg',
].map((f) => path.join(IMAGES, 'shop cover photos', f));
const LOGO = path.join(IMAGES, 'shop logo', 'barber.png');

/** Demo data: real barbershop covers (images/) on the seeded shops, uploaded through the barber UI. */
test('prepare: upload shop photos as each barber', async ({ page }) => {
  test.setTimeout(10 * 60_000);
  const owners = ['barber', 'barber2', 'barber3', 'barber4', 'barber5', 'barber6'];
  for (const [i, who] of owners.entries()) {
    await page.context().clearCookies();
    await loginAs(page, who === 'barber' ? 'barber' : `${who}@demo.com`);
    await page.goto('/barber/shop');
    const files = page.locator('input[type=file]');
    await files.nth(1).setInputFiles(COVERS[i % COVERS.length]!);
    await expect(page.getByText('Cover photo saved').first()).toBeVisible({ timeout: 60_000 });
    if (i === 0) {
      await files.nth(0).setInputFiles(LOGO);
      await expect(page.getByText('Logo saved').first()).toBeVisible({ timeout: 60_000 });
    }
  }
  // Public pages are cached for about a minute (Cache Components).
  await page.waitForTimeout(70_000);
});

test('public pages', async ({ page }) => {
  await page.goto('/');
  await shot(page, '01-home');
  await page.goto('/shops');
  await shot(page, '02-shops-list');
  await page
    .getByRole('radio', { name: /map/i })
    .or(page.getByRole('button', { name: /^map$/i }))
    .first()
    .click();
  await page.waitForTimeout(2500);
  await shot(page, '03-shops-map', false);
  await page.goto('/shops/fade-studio');
  await shot(page, '04-shop-page');
  await page.goto('/help');
  await shot(page, '05-help-centre');
});

test('chat assistant', async ({ page }) => {
  await page.goto('/shops/fade-studio');
  await page.getByRole('button', { name: 'Open chat assistant' }).click();
  await page
    .getByPlaceholder('Ask about booking or a shop…')
    .fill('What services does Fade Studio offer and how much do they cost?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('button', { name: 'Helpful' }).last()).toBeVisible({
    timeout: 90_000,
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '06-chat-assistant.png') });
});

test('customer pages', async ({ page }) => {
  await as(page, 'customer');
  await page.goto('/book/fade-studio');
  const haircut = page.getByRole('checkbox', { name: /^Haircut/ });
  await expect(async () => {
    if (!(await haircut.isChecked())) await haircut.click();
    await expect(haircut).toBeChecked({ timeout: 1000 });
  }).toPass();
  await page.getByRole('button', { name: 'Continue' }).first().click();
  await page.getByLabel(/any available barber/i).check();
  await page.getByRole('button', { name: 'Continue' }).first().click();
  await page.getByRole('group', { name: 'Choose a date' }).getByRole('button').nth(1).click();
  await expect(
    page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?[AP]M, /i }).first(),
  ).toBeVisible();
  await shot(page, '07-booking-slots');
  await page.goto('/account/bookings');
  await shot(page, '08-my-bookings');
  await page.goto('/account/reviews');
  await shot(page, '09-my-reviews');
});

test('barber pages', async ({ page }) => {
  await as(page, 'barber');
  await page.goto('/barber');
  await shot(page, '10-barber-dashboard');
  await page.goto('/barber/calendar');
  await shot(page, '11-barber-calendar');
  await page.goto('/barber/bookings');
  await shot(page, '12-barber-bookings');
  await page.goto('/barber/services');
  await shot(page, '13-barber-services');
  await page.goto('/barber/reviews');
  await shot(page, '14-barber-reviews');
});

test('admin pages', async ({ page }) => {
  await as(page, 'admin');
  await page.goto('/admin');
  await shot(page, '15-admin-dashboard');
  await page.goto('/admin/shops');
  await shot(page, '16-admin-shops');
  await page.goto('/admin/users');
  await shot(page, '17-admin-users');
  await page.goto('/admin/chatbot');
  await shot(page, '18-admin-chatbot');
});

test.describe('dark mode', () => {
  test.use({ colorScheme: 'dark' });
  test('dark pages', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
    await page.goto('/');
    await shot(page, '19-home-dark');
    await page.goto('/shops/fade-studio');
    await shot(page, '20-shop-page-dark');
    await as(page, 'barber');
    await page.goto('/barber');
    await shot(page, '21-barber-dashboard-dark');
  });
});

test.describe('mobile', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  test('mobile pages', async ({ page }) => {
    await page.goto('/');
    await shot(page, '22-mobile-home');
    await page.goto('/shops/fade-studio');
    await shot(page, '23-mobile-shop-page');
  });
});
