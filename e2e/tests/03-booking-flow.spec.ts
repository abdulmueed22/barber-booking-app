import { expect, test, type Page } from '@playwright/test';
import { loginAs, uniqueEmail } from '../helpers/auth';
import { markEmailVerified, moveBookingToPast } from '../helpers/db';

/**
 * BUILDPLAN 11.5: customer books (manual-confirm shop) → barber confirms → completes → customer reviews.
 * A fresh customer is registered so the barber can find the booking by a unique name.
 */
test.describe.configure({ mode: 'serial' });

const suffix = Date.now().toString().slice(-6);
const customerName = `E2E Booker ${suffix}`;
const customerEmail = uniqueEmail('booker');
const customerPassword = 'E2e@Pass123';
let bookingId = '';

async function openBookingActions(page: Page) {
  await page.goto('/barber/bookings');
  const search = page.getByLabel(/search/i).first();
  await search.fill(customerName);
  await search.press('Enter');
  const actions = page.getByRole('button', { name: new RegExp(`Actions for ${customerName}`) });
  await expect(actions.first()).toBeVisible();
  return actions.first();
}

test('customer registers from the booking page and books a slot', async ({ page }) => {
  await page.goto('/shops/the-gentlemens-cut');
  await page
    .getByRole('link', { name: /book now/i })
    .first()
    .click();
  // Guests are sent to login with ?next=, then on to register.
  await expect(page).toHaveURL(/\/login\?next=/);
  await page
    .getByRole('link', { name: /sign up|create an account|register/i })
    .last()
    .click();
  await page.getByLabel('Full name').fill(customerName);
  await page.getByLabel('Email').fill(customerEmail);
  await page.getByLabel('Phone').fill('03001234567');
  await page.getByLabel('Password', { exact: true }).fill(customerPassword);
  await page.getByRole('button', { name: /create account|sign up|register/i }).click();
  await expect(page).toHaveURL(/\/book\/the-gentlemens-cut/, { timeout: 30_000 });
  // Booking needs a verified email (task 2.6); the console mailer only logs the link.
  await expect(page.getByText(/verify your email/i).first()).toBeVisible();
  await markEmailVerified(customerEmail);
  await page.reload();
  await expect(page.getByText(/verify your email/i)).toHaveCount(0);

  // Step 1: service
  const haircut = page.getByRole('checkbox', { name: /^Haircut/ });
  await expect(async () => {
    if (!(await haircut.isChecked())) await haircut.click();
    await expect(haircut).toBeChecked({ timeout: 1000 });
  }).toPass();
  await page.getByRole('button', { name: 'Continue' }).first().click();
  // Step 2: barber
  await page.getByLabel(/any available barber/i).check();
  await page.getByRole('button', { name: 'Continue' }).first().click();
  // Step 3: first free slot (moves to later dates if today has none)
  const slot = page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?[AP]M, /i });
  for (
    let i = 0;
    i < 7 &&
    !(await slot
      .first()
      .isVisible()
      .catch(() => false));
    i++
  ) {
    const days = page
      .getByRole('group', { name: 'Choose a date' })
      .getByRole('button', { pressed: false });
    await days.nth(i).click();
    await page.waitForTimeout(800);
  }
  await slot.first().click();
  await page.getByRole('button', { name: 'Continue' }).first().click();
  // Step 4: confirm
  await page.getByLabel(/note for the barber/i).fill('E2E test booking, please ignore.');
  await page.getByRole('button', { name: 'Confirm booking' }).first().click();

  await expect(page).toHaveURL(/\/book\/success\/[0-9a-f-]{36}/, { timeout: 30_000 });
  bookingId = page.url().split('/').pop()!;
  await expect(page.getByText(/pending/i).first()).toBeVisible();
});

test('barber confirms the booking', async ({ page }) => {
  expect(bookingId).not.toBe('');
  await loginAs(page, 'barber2');
  const actions = await openBookingActions(page);
  await actions.click();
  await page.getByRole('menuitem', { name: /^confirm$/i }).click();
  await expect(page.getByText('Booking confirmed').first()).toBeVisible();
  await expect(
    page.getByRole('row', { name: new RegExp(customerName) }).getByText(/confirmed/i),
  ).toBeVisible();
});

test('customer sees the confirmed booking and a notification', async ({ page }) => {
  await loginAs(page, customerEmail, customerPassword);
  await page.goto('/account/bookings');
  await expect(
    page.getByRole('link', { name: /view booking at the gentlemen's cut/i }).first(),
  ).toBeVisible();
  await expect(page.getByText(/confirmed/i).first()).toBeVisible();
  await page
    .getByRole('button', { name: /notifications/i })
    .first()
    .click();
  await expect(page.getByText(/confirmed/i).last()).toBeVisible();
});

test('barber marks the booking completed after it starts', async ({ page }) => {
  await moveBookingToPast(bookingId);
  await loginAs(page, 'barber2');
  await page.goto(`/barber/bookings?preset=past&q=${encodeURIComponent(customerName)}`);
  const actions = page
    .getByRole('button', { name: new RegExp(`Actions for ${customerName}`) })
    .first();
  await expect(actions).toBeVisible();
  await actions.click();
  await page.getByRole('menuitem', { name: /mark completed|complete/i }).click();
  await expect(page.getByText(/booking completed|marked completed/i).first()).toBeVisible();
});

test('customer leaves a 5-star review', async ({ page, request }) => {
  await loginAs(page, customerEmail, customerPassword);
  await page.goto('/account/bookings?tab=past');
  await page
    .getByRole('button', { name: /write a review/i })
    .first()
    .click();
  await page.getByRole('radio', { name: /^5 stars/ }).check({ force: true });
  await page
    .getByLabel(/comment/i)
    .fill('Great fade and friendly staff. Booking was quick and easy!');
  await page.getByRole('button', { name: 'Post review' }).click();
  await expect(page.getByText('Thanks for your review')).toBeVisible();

  await page.goto('/account/reviews');
  await expect(page.getByText(/great fade and friendly staff/i)).toBeVisible();

  const shop = (await (await request.get('/api/v1/shops/the-gentlemens-cut')).json()) as {
    id: string;
  };
  const reviews: unknown = await (await request.get(`/api/v1/shops/${shop.id}/reviews`)).json();
  expect(JSON.stringify(reviews)).toContain('Great fade and friendly staff');
});
