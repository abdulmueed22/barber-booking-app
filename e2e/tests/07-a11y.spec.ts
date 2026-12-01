import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { loginAs, type Account } from '../helpers/auth';

/** Task 11.3: no serious or critical axe violations on key pages, in light and dark mode. */
const PAGES: { path: string; as?: Account }[] = [
  { path: '/' },
  { path: '/shops' },
  { path: '/shops/fade-studio' },
  { path: '/login' },
  { path: '/help' },
  { path: '/about' },
  { path: '/account/bookings', as: 'customer' },
  { path: '/barber', as: 'barber' },
  { path: '/admin', as: 'admin' },
];

async function scan(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('.leaflet-container')
    .analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`a11y ${scheme}`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });
    for (const { path, as } of PAGES) {
      test(`${path}${as ? ` (${as})` : ''}`, async ({ page }) => {
        await page.addInitScript((theme) => localStorage.setItem('theme', theme), scheme);
        if (as) await loginAs(page, as);
        await page.goto(path);
        await page.waitForLoadState('load');
        await page.waitForTimeout(1500);
        expect(await scan(page)).toEqual([]);
      });
    }
  });
}
