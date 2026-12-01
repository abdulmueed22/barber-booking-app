import { expect, type Page } from '@playwright/test';

export const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Demo@12345';

export const ACCOUNTS = {
  admin: 'admin@demo.com',
  customer: 'customer@demo.com',
  customer2: 'customer2@demo.com',
  barber: 'barber@demo.com', // owns Fade Studio (auto-confirm)
  barber2: 'barber2@demo.com', // owns The Gentlemen's Cut (manual confirm)
  barber7: 'barber7@demo.com', // owns Model Town Barbers (pending approval)
} as const;

export type Account = keyof typeof ACCOUNTS;

/** Logs in through the real /login form. `who` is a demo account key (see ACCOUNTS) or an email. */
export async function loginAs(page: Page, who: string, password = DEMO_PASSWORD) {
  const email = who in ACCOUNTS ? ACCOUNTS[who as Account] : who;
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /^log in$/i }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
}

/** Clears the session so the next loginAs starts fresh. */
export async function logout(page: Page) {
  await page.context().clearCookies();
}

/** A unique, valid email for accounts created by a test run. */
export function uniqueEmail(prefix: string) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@e2e.test`;
}
