import { defineConfig, devices } from '@playwright/test';

/**
 * E2E suite (BUILDPLAN 11.5) plus the recorded product walkthrough.
 *
 * - `e2e`      functional specs in e2e/tests (run: npm run e2e)
 * - `screenshots` full-page README screenshots into e2e/screenshots (run: npm run e2e:screenshots)
 * - `showcase` one long recorded walkthrough in e2e/showcase (run: npm run e2e:showcase),
 *              then npm run e2e:video turns the raw recording into e2e/videos/*.mp4 at 1.5x
 *
 * Both projects share one database (the seeded dev DB), so they run with one worker.
 * Start the app first (npm run build, then start both apps) or let `webServer` start it.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
    timezoneId: 'Asia/Karachi',
    locale: 'en-PK',
  },
  projects: [
    {
      name: 'e2e',
      testDir: 'e2e/tests',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'screenshots',
      testDir: 'e2e/showcase',
      testMatch: 'screenshots.spec.ts',
      use: { ...devices['Desktop Chrome'], colorScheme: 'light' },
    },
    {
      name: 'showcase',
      testDir: 'e2e/showcase',
      testMatch: 'walkthrough.spec.ts',
      timeout: 30 * 60_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        colorScheme: 'light',
        video: { mode: 'on', size: { width: 1440, height: 900 } },
        launchOptions: { slowMo: 60 },
      },
    },
  ],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : [
        {
          command: 'npm run start -w @barber/api',
          url: 'http://localhost:4000/api/v1/health',
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
        {
          command: 'npm run start -w @barber/web',
          url: baseURL,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      ],
});
