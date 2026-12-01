import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { DEMO_PASSWORD } from '../helpers/auth';
import { markEmailVerified, moveBookingToPast } from '../helpers/db';
import { Director } from './director';

/**
 * The recorded product walkthrough (raw video in test-results, sped up to 1.5x into e2e/videos by
 * `npm run e2e:video`). One page and one video for the whole story:
 * guest browsing → AI assistant → a new barber registers a shop with real photos → admin approves →
 * customer books → barber confirms and completes → customer reviews → dark mode.
 */

const IMAGES = path.resolve(__dirname, '../../images');
const COVER = path.join(IMAGES, 'shop cover photos', 'istockphoto-1973194125-1024x1024.jpg');
const GALLERY = [
  path.join(IMAGES, 'shop cover photos', 'istockphoto-1973194130-1024x1024.jpg'),
  path.join(IMAGES, 'shop cover photos', 'istockphoto-640274128-1024x1024.jpg'),
];
const LOGO = path.join(IMAGES, 'shop logo', 'barber.png');

const stamp = Date.now().toString().slice(-4);
const SHOP = `Royal Trim Lounge ${stamp}`;
const OWNER = 'Kamran Javed';
const OWNER_EMAIL = `kamran.${stamp}.${Date.now()}@demo.test`;
const OWNER_PASSWORD = 'Royal@Trim2026';

test('Barber Booking: full product walkthrough', async ({ page }) => {
  const d = new Director(page);
  await d.setup();

  const logIn = async (email: string, password: string) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await d.type(page.getByLabel('Email'), email, 30);
    await d.type(page.getByLabel('Password', { exact: true }), password, 30);
    await d.click(page.getByRole('button', { name: /^log in$/i }), 300);
    await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
    await d.pause(1200);
  };

  const waitForAnswer = async (p: Page) => {
    await expect(p.getByRole('button', { name: 'Helpful' }).last()).toBeVisible({
      timeout: 90_000,
    });
  };

  // ── Intro ────────────────────────────────────────────────────────────────────────────────────────
  await page.goto('/');
  await d.titleCard(
    {
      tag: 'Full-stack project',
      title: 'Barber Booking',
      text: 'Find a barber, book a time slot, manage your shop, and ask an AI assistant. Built end to end.',
      chips: ['Next.js 16', 'Express', 'PostgreSQL + pgvector', 'Gemini RAG chatbot', 'TypeScript'],
    },
    4200,
  );

  // ── 1. Guest browsing ───────────────────────────────────────────────────────────────────────────
  await d.caption('1 · Guest', 'Browse barbershops without an account');
  await d.pause(1200);
  await d.scroll(700);
  await d.pause(800);
  await d.scroll(800);
  await d.pause(800);
  await d.scrollToTop();

  await d.click(page.getByRole('link', { name: 'Find a barber' }).first(), 1500);
  await d.type(page.getByPlaceholder('Search by shop, area or city'), 'Lahore', 70);
  await page.keyboard.press('Enter');
  await d.pause(1800);
  await d.click(
    page
      .getByRole('radio', { name: /map/i })
      .or(page.getByRole('button', { name: /^map$/i }))
      .first(),
    2500,
  );
  await d.click(
    page
      .getByRole('radio', { name: /list/i })
      .or(page.getByRole('button', { name: /^list$/i }))
      .first(),
    1200,
  );

  await d.click(page.getByRole('link', { name: /fade studio/i }).first(), 2000);
  await expect(page.getByRole('heading', { level: 1, name: /fade studio/i })).toBeVisible();
  await d.scroll(600);
  await d.pause(900);
  await d.scroll(700);
  await d.pause(900);
  await d.scroll(800);
  await d.pause(900);
  await d.scrollToTop();

  // ── 2. AI assistant (RAG) ───────────────────────────────────────────────────────────────────────
  await d.caption(
    '2 · AI assistant',
    'RAG chatbot answers from the help centre and live shop data',
  );
  await d.click(page.getByRole('button', { name: 'Open chat assistant' }), 900);
  const ask = page.getByPlaceholder('Ask about booking or a shop…');
  await d.type(ask, 'How do I book an appointment?', 40);
  await d.click(page.getByRole('button', { name: 'Send' }), 300);
  await waitForAnswer(page);
  await d.pause(3500);
  await d.type(ask, 'What are the opening hours of Fade Studio?', 40);
  await d.click(page.getByRole('button', { name: 'Send' }), 300);
  await waitForAnswer(page);
  await d.pause(3500);
  await d.click(page.getByRole('button', { name: 'Helpful' }).last(), 800);
  await d.click(page.getByRole('button', { name: 'Close chat assistant' }).first(), 800);

  // ── 3. A new barber registers their shop ────────────────────────────────────────────────────────
  await d.caption('3 · Barber', 'A new barber signs up and lists their shop');
  await page.goto('/register?role=barber');
  await d.pause(1000);
  await d.type(page.getByLabel('Full name'), OWNER);
  await d.type(page.getByLabel('Email'), OWNER_EMAIL, 25);
  await d.type(page.getByLabel('Phone'), '03214567890');
  await d.type(page.getByLabel('Password', { exact: true }), OWNER_PASSWORD, 30);
  await d.click(
    page.getByRole('button', { name: /create (barber )?account|sign up|register/i }),
    300,
  );
  await expect(page.getByRole('heading', { name: 'Set up your shop' })).toBeVisible({
    timeout: 30_000,
  });
  // As if the barber clicked the link in the verification email (the console mailer only logs it).
  await markEmailVerified(OWNER_EMAIL);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Set up your shop' })).toBeVisible();
  await d.pause(1500);

  // Step 1: details
  await d.caption('3 · Barber', 'Step 1 of 6: shop details');
  await d.type(page.getByLabel('Shop name'), SHOP, 40);
  await d.type(page.getByLabel('Shop phone'), '04235761234');
  await d.type(
    page.getByLabel('Description (optional)'),
    'Modern gentlemen’s grooming in Gulberg: skin fades, beard sculpting and hot towel shaves.',
    18,
  );
  await d.click(page.getByRole('button', { name: /continue/i }).last(), 1800);

  // Step 2: address + map pin
  await d.caption('3 · Barber', 'Step 2 of 6: address and map location');
  await d.type(page.getByLabel('Street address'), '45-B Main Boulevard, Gulberg III', 30);
  await d.type(page.getByLabel('Area (optional)'), 'Gulberg');
  await d.type(page.getByLabel('City'), 'Lahore');
  // Coordinates typed directly (the free Nominatim geocoder is rate-limited); the pin follows.
  await d.type(page.getByLabel('Latitude'), '31.5161', 60);
  await d.type(page.getByLabel('Longitude'), '74.3429', 60);
  await d.pause(1500);
  await d.click(page.getByRole('button', { name: /continue/i }).last(), 1800);

  // Step 3: hours
  await d.caption('3 · Barber', 'Step 3 of 6: opening hours');
  await d.pause(1200);
  await d.scroll(400);
  await d.click(page.getByRole('button', { name: /continue/i }).last(), 1800);

  // Step 4: services
  await d.caption('3 · Barber', 'Step 4 of 6: services and prices');
  const services: [string, string][] = [
    ['Signature skin fade', '1200'],
    ['Beard sculpt and line-up', '700'],
  ];
  for (const [name, price] of services) {
    await d.click(page.getByRole('button', { name: 'Add service' }).first(), 700);
    const dialog = page.getByRole('dialog');
    await d.type(dialog.getByLabel('Name'), name, 35);
    await d.type(dialog.getByLabel('Price'), price);
    await d.click(dialog.getByRole('button', { name: 'Add service' }), 1200);
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await d.pause(600);
  }
  await d.pause(800);
  await d.click(page.getByRole('button', { name: /continue/i }).last(), 1800);

  // Step 5: photos from the images folder
  await d.caption('3 · Barber', 'Step 5 of 6: upload logo, cover and gallery photos');
  const files = page.locator('input[type=file]');
  await d.moveTo(page.getByText('Logo').first());
  await files.nth(0).setInputFiles(LOGO);
  await expect(page.getByText('Logo saved').first()).toBeVisible({ timeout: 60_000 });
  await d.pause(800);
  await d.moveTo(page.getByText('Cover photo').first());
  await files.nth(1).setInputFiles(COVER);
  await expect(page.getByText('Cover photo saved').first()).toBeVisible({ timeout: 60_000 });
  await d.pause(800);
  for (const photo of GALLERY) {
    await page.locator('input[type=file]').last().setInputFiles(photo);
    await expect(page.getByText('Photo added').first()).toBeVisible({ timeout: 60_000 });
    await d.pause(900);
  }
  await d.scroll(500);
  await d.pause(1500);
  await d.click(page.getByRole('button', { name: /continue/i }).last(), 1800);

  // Step 6: review and submit
  await d.caption('3 · Barber', 'Step 6 of 6: review and submit for approval');
  await d.scroll(600);
  await d.pause(1000);
  await d.click(page.getByRole('button', { name: 'Submit for approval' }), 2500);
  await expect(page).toHaveURL(/\/barber(?!\/onboarding)/, { timeout: 30_000 });
  await d.pause(2000);

  // ── 4. Admin approves ───────────────────────────────────────────────────────────────────────────
  await d.caption('4 · Admin', 'Admin reviews the new shop and approves it');
  await logIn('admin@demo.com', DEMO_PASSWORD);
  await d.pause(1500);
  await d.scroll(600);
  await d.pause(1200);
  await d.scrollToTop();
  await page.goto('/admin/shops?status=pending');
  await d.pause(1500);
  await d.click(page.getByRole('link', { name: SHOP }).first(), 1800);
  await d.scroll(700);
  await d.pause(1200);
  await d.scrollToTop();
  await d.click(page.getByRole('button', { name: 'Approve' }), 900);
  await d.click(page.getByRole('alertdialog').getByRole('button', { name: 'Approve shop' }), 2000);
  await expect(page.getByText(/shop approved/i).first()).toBeVisible();

  await d.caption('4 · Admin', 'Users, bookings, moderation and the chatbot knowledge base');
  for (const p of ['/admin/users', '/admin/bookings', '/admin/reviews', '/admin/chatbot']) {
    await page.goto(p);
    await d.pause(2200);
  }

  // ── 5. Customer books ───────────────────────────────────────────────────────────────────────────
  await d.caption('5 · Customer', 'A customer finds the new shop and books a slot');
  await logIn('customer@demo.com', DEMO_PASSWORD);
  await page.goto('/shops');
  await d.type(page.getByPlaceholder('Search by shop, area or city'), 'Royal Trim', 60);
  await page.keyboard.press('Enter');
  await d.pause(1800);
  const card = page.getByRole('link', { name: new RegExp(SHOP) }).first();
  if (await card.isVisible().catch(() => false)) {
    await d.click(card, 2000);
  } else {
    // The public listing is cached for about a minute after approval; open the shop directly.
    await page.goto(`/shops/royal-trim-lounge-${stamp}`);
    await d.pause(1500);
  }
  await d.scroll(600);
  await d.pause(1000);
  await d.scrollToTop();
  await d.click(page.getByRole('link', { name: /book now/i }).first(), 1800);

  const fade = page.getByRole('checkbox', { name: /^Signature skin fade/ });
  await d.moveTo(fade);
  await expect(async () => {
    if (!(await fade.isChecked())) await fade.click();
    await expect(fade).toBeChecked({ timeout: 1000 });
  }).toPass();
  await d.pause(600);
  await d.click(page.getByRole('button', { name: 'Continue' }).first(), 1200);
  // A one-barber shop skips the barber step.
  const anyBarber = page.getByLabel(/any available barber/i);
  if (await anyBarber.isVisible().catch(() => false)) {
    await d.click(anyBarber, 600);
    await d.click(page.getByRole('button', { name: 'Continue' }).first(), 1500);
  }
  const slot = page.getByRole('button', { name: /^\d{1,2}:\d{2}\s?[AP]M, /i });
  const days = page.getByRole('group', { name: 'Choose a date' }).getByRole('button');
  // Tomorrow or the next open day, so the slot grid is full in the video.
  await d.click(days.nth(1), 1500);
  for (
    let i = 2;
    i < 7 &&
    !(await slot
      .first()
      .isVisible()
      .catch(() => false));
    i++
  ) {
    await d.click(days.nth(i), 1500);
  }
  await d.click(slot.nth(Math.min(4, (await slot.count()) - 1)), 900);
  await d.click(page.getByRole('button', { name: 'Continue' }).first(), 1500);
  await d.type(
    page.getByLabel(/note for the barber/i),
    'Low fade please, keep the length on top.',
    30,
  );
  await d.click(page.getByRole('button', { name: 'Confirm booking' }).first(), 300);
  await expect(page).toHaveURL(/\/book\/success\/[0-9a-f-]{36}/, { timeout: 30_000 });
  const bookingId = page.url().split('/').pop()!;
  await d.pause(3000);

  // ── 6. Barber confirms ──────────────────────────────────────────────────────────────────────────
  await d.caption('6 · Barber', 'The barber gets the request and confirms it');
  await logIn(OWNER_EMAIL, OWNER_PASSWORD);
  await d.pause(1500);
  await d.click(page.getByRole('button', { name: /notifications/i }).first(), 2000);
  await page.keyboard.press('Escape');
  await page.goto('/barber/bookings');
  await d.pause(1500);
  const actions = page.getByRole('button', { name: /^Actions for Ali Hassan/ }).first();
  await d.click(actions, 800);
  await d.click(page.getByRole('menuitem', { name: /^confirm$/i }), 1800);
  await expect(page.getByText('Booking confirmed').first()).toBeVisible();
  await page.goto('/barber/calendar');
  await d.pause(3000);

  // The appointment happens… (moved into the past so it can be completed on camera)
  await moveBookingToPast(bookingId);
  await d.caption('6 · Barber', 'After the appointment: mark it completed');
  await page.goto('/barber/bookings?preset=past');
  await d.pause(1500);
  await d.click(page.getByRole('button', { name: /^Actions for Ali Hassan/ }).first(), 800);
  await d.click(page.getByRole('menuitem', { name: /mark completed/i }), 1800);
  await page.goto('/barber');
  await d.pause(1500);
  await d.scroll(600);
  await d.pause(1500);

  // ── 7. Customer reviews ─────────────────────────────────────────────────────────────────────────
  await d.caption('7 · Customer', 'The customer rates the visit');
  await logIn('customer@demo.com', DEMO_PASSWORD);
  await page.goto('/account/bookings?tab=past');
  await d.pause(1500);
  const ourBooking = page.locator('article').filter({ hasText: SHOP }).first();
  await d.click(ourBooking.getByRole('button', { name: /write a review/i }), 900);
  const five = page.getByRole('radio', { name: /^5 stars/ });
  await d.moveTo(five);
  await five.check({ force: true });
  await d.pause(500);
  await d.type(
    page.getByLabel(/comment/i),
    'Best skin fade I have had in Lahore. Booking took less than a minute!',
    25,
  );
  await d.click(page.getByRole('button', { name: 'Post review' }), 2000);
  await page.goto('/account/reviews');
  await d.pause(2500);

  // ── 8. Dark mode ────────────────────────────────────────────────────────────────────────────────
  await d.caption('8 · Theme', 'Light and dark mode, accessible contrast in both');
  await page.goto('/');
  await d.pause(1000);
  await d.click(
    page.getByRole('button', { name: /switch to dark theme|dark theme/i }).first(),
    1500,
  );
  const darkItem = page.getByRole('menuitem', { name: /dark/i });
  if (await darkItem.isVisible().catch(() => false)) await d.click(darkItem, 1200);
  await d.scroll(900);
  await d.pause(1000);
  await d.scrollToTop();
  await page.goto('/shops/fade-studio');
  await d.pause(2000);
  await d.scroll(800);
  await d.pause(1200);
  await d.scrollToTop();

  // ── Outro ───────────────────────────────────────────────────────────────────────────────────────
  await d.clearCaption();
  await d.titleCard(
    {
      tag: 'Thanks for watching',
      title: 'Barber Booking',
      text: 'Guests, customers, barbers and admins, plus an AI assistant, in one app.',
      chips: [
        'Role-based access',
        'Real-time slots',
        'Cloudinary uploads',
        'Email notifications',
        'RAG + Gemini',
      ],
    },
    4500,
  );
});
