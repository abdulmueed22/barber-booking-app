import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loginAs } from '../helpers/auth';

const IMAGES = path.resolve(__dirname, '../../images');
const suffix = Date.now().toString().slice(-5);

test.describe('Barber dashboard (Fade Studio)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'barber');
  });

  test('dashboard shows today, stats and navigation', async ({ page }) => {
    await page.goto('/barber');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const link of ['Bookings', 'Calendar', 'Services', 'Staff', 'Hours', 'Reviews']) {
      await expect(page.getByRole('link', { name: new RegExp(`^${link}`) }).first()).toBeVisible();
    }
  });

  test('services: add, hide, edit and delete a service', async ({ page }) => {
    const name = `E2E Beard Sculpt ${suffix}`;
    await page.goto('/barber/services');
    await page.getByRole('button', { name: 'Add service' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByLabel('Price').fill('950');
    await dialog.getByRole('button', { name: 'Add service' }).click();
    await expect(page.getByText(name).first()).toBeVisible();

    await page
      .getByRole('switch', { name: `${name} visible to customers` })
      .first()
      .click();
    await expect(page.getByText(`${name} is hidden`).first()).toBeVisible();

    await page
      .getByRole('button', { name: `Edit ${name}` })
      .first()
      .click();
    await page.getByRole('dialog').getByLabel('Price').fill('1100');
    await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Service saved').first()).toBeVisible();

    await page
      .getByRole('button', { name: `Delete ${name}` })
      .first()
      .click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /delete/i })
      .click();
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test('staff: add and remove a barber', async ({ page }) => {
    const name = `E2E Staff ${suffix}`;
    await page.goto('/barber/staff');
    await page
      .getByRole('button', { name: /add (a )?barber/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByRole('checkbox').first().check();
    await dialog.getByRole('button', { name: 'Add barber' }).click();
    await expect(page.getByText(name).first()).toBeVisible();

    await page
      .getByRole('button', { name: new RegExp(`(delete|remove) ${name}`, 'i') })
      .first()
      .click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /delete|remove/i })
      .click();
    await expect(page.getByText(`${name} deleted`).first()).toBeVisible();
  });

  test('hours page saves', async ({ page }) => {
    await page.goto('/barber/hours');
    await expect(page.getByRole('switch', { name: 'Open on Monday' })).toBeVisible();
    await page.getByRole('button', { name: 'Save hours' }).click();
    await expect(page.getByText(/hours saved|saved/i).first()).toBeVisible();
  });

  test('calendar and bookings list render', async ({ page }) => {
    await page.goto('/barber/calendar');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add walk-in' }).first()).toBeVisible();
    await page.goto('/barber/bookings');
    await expect(
      page
        .getByRole('table')
        .or(page.getByText(/no bookings/i))
        .first(),
    ).toBeVisible();
  });

  test('adds a walk-in booking', async ({ page }) => {
    await page.goto('/barber/bookings');
    await page.getByRole('button', { name: 'Add walk-in' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Customer name (optional)').fill(`Walk-in ${suffix}`);
    await dialog.getByRole('checkbox').first().check();
    await dialog.getByRole('button', { name: 'Add walk-in' }).click();
    await expect(page.getByText('Walk-in added').first()).toBeVisible();
  });

  test('replies to a customer review', async ({ page }) => {
    await page.goto('/barber/reviews');
    const reply = page.getByRole('button', { name: /^Reply to / }).first();
    await expect(reply).toBeVisible();
    await reply.click();
    await page
      .getByLabel(/your public reply/i)
      .first()
      .fill('Thank you for visiting Fade Studio! See you again soon.');
    await page.getByRole('button', { name: 'Post reply' }).first().click();
    await expect(page.getByText(/reply posted/i).first()).toBeVisible();
  });

  test('shop details: edit description and upload cover and logo', async ({ page }) => {
    await page.goto('/barber/shop');
    const description = page.getByLabel('Description (optional)');
    await description.fill(
      'Precision fades, classic cuts and hot towel shaves in the heart of Gulberg. Walk-ins welcome.',
    );
    await page.getByRole('button', { name: 'Save details' }).click();
    await expect(page.getByText(/saved/i).first()).toBeVisible();

    const cover = path.join(IMAGES, 'shop cover photos', 'istockphoto-1973194125-1024x1024.jpg');
    const logo = path.join(IMAGES, 'shop logo', 'barber.png');
    await page.locator('input[type=file]').nth(1).setInputFiles(cover);
    await expect(page.getByText('Cover photo saved').first()).toBeVisible({ timeout: 60_000 });
    await page.locator('input[type=file]').nth(0).setInputFiles(logo);
    await expect(page.getByText('Logo saved').first()).toBeVisible({ timeout: 60_000 });
  });

  test('settings: account details save', async ({ page }) => {
    await page.goto('/barber/settings');
    const phone = page.getByLabel('Phone');
    await phone.fill('+923001110009');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText(/saved|updated/i).first()).toBeVisible();
    await phone.fill('+923001110001');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });
});
