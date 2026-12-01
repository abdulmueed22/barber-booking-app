import { expect, test } from '@playwright/test';

/** RAG chatbot (Phase 10): a real Gemini/Groq answer streamed over SSE, with sources. */
test.describe('Chat assistant', () => {
  test('answers a question about booking from the knowledge base', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open chat assistant' }).click();
    const panel = page
      .getByRole('dialog', { name: /chat assistant/i })
      .or(page.getByRole('region', { name: /chat assistant/i }))
      .first();
    await expect(panel).toBeVisible();
    await page.getByPlaceholder('Ask about booking or a shop…').fill('How do I cancel a booking?');
    await page.getByRole('button', { name: 'Send' }).click();

    // Wait for streaming to finish (the Stop button goes away and feedback buttons appear).
    await expect(page.getByRole('button', { name: 'Helpful' }).first()).toBeVisible({
      timeout: 60_000,
    });
    const text = (await panel.innerText()).toLowerCase();
    expect(text).toContain('cancel');
    expect(text).not.toContain("i don't know the answer to that yet");
    await page.getByRole('button', { name: 'Helpful' }).first().click();
  });

  test('answers a shop-specific question', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open chat assistant' }).click();
    await page
      .getByPlaceholder('Ask about booking or a shop…')
      .fill('What are the opening hours of Fade Studio?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByRole('button', { name: 'Helpful' }).first()).toBeVisible({
      timeout: 60_000,
    });
    const body = (await page.locator('body').innerText()).toLowerCase();
    expect(body).toMatch(/fade studio/);
    expect(body).toMatch(/\d{1,2}:\d{2}/);
  });
});
