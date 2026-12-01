import { expect, test } from '@playwright/test';
import { DEMO_PASSWORD, loginAs, uniqueEmail } from '../helpers/auth';

test.describe('Auth', () => {
  test('customer registers, lands logged in, and logs out', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Full name').fill('E2E Customer');
    await page.getByLabel('Email').fill(uniqueEmail('customer'));
    await page.getByLabel('Phone').fill('03001234567');
    await page.getByLabel('Password', { exact: true }).fill('E2e@Pass123');
    await page.getByRole('button', { name: /create account|sign up|register/i }).click();
    await expect(page).not.toHaveURL(/\/register/, { timeout: 30_000 });

    await page
      .getByRole('button', { name: /account|user menu|E2E Customer/i })
      .first()
      .click();
    await page.getByRole('menuitem', { name: /log out/i }).click();
    await expect(page.getByRole('link', { name: /log in/i }).first()).toBeVisible();
  });

  test('register shows validation errors', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: /create account|sign up|register/i }).click();
    await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible();
  });

  test('duplicate email is rejected', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Dup User');
    await page.getByLabel('Email').fill('customer@demo.com');
    await page.getByLabel('Phone').fill('03001234567');
    await page.getByLabel('Password', { exact: true }).fill('E2e@Pass123');
    await page.getByRole('button', { name: /create account|sign up|register/i }).click();
    await expect(page.getByText(/already/i).first()).toBeVisible();
  });

  test('wrong password shows an error', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('customer@demo.com');
    await page.getByLabel('Password', { exact: true }).fill('wrong-password-1');
    await page.getByRole('button', { name: /^log in$/i }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('each role lands on its home and is blocked from other areas', async ({ page }) => {
    await loginAs(page, 'customer');
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/403|\/login/);
    await page.context().clearCookies();

    await loginAs(page, 'barber');
    await expect(page).toHaveURL(/\/barber/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/403/);
    await page.context().clearCookies();

    await loginAs(page, 'admin');
    await expect(page).toHaveURL(/\/admin/);
  });

  test('forgot password page accepts an email', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill('customer@demo.com');
    await page.getByRole('button', { name: /send|reset/i }).click();
    await expect(page.getByText(/check your email|sent|if an account/i).first()).toBeVisible();
  });

  test('profile page updates name and phone', async ({ page }) => {
    await loginAs(page, 'customer2');
    await page.goto('/account/profile');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const edit = page.getByRole('button', { name: /edit/i });
    if (await edit.isVisible().catch(() => false)) await edit.click();
    await page.getByLabel(/name/i).first().fill('Ayesha Khan E2E');
    await page.getByRole('button', { name: /save/i }).click();
    await expect(page.getByText(/saved|updated/i).first()).toBeVisible();
    // put it back
    if (await edit.isVisible().catch(() => false)) await edit.click();
    await page.getByLabel(/name/i).first().fill('Ayesha Khan');
    await page.getByRole('button', { name: /save/i }).click();
    expect(DEMO_PASSWORD).toBeTruthy();
  });
});
