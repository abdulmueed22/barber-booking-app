import { describe, expect, it } from 'vitest';
import type { RenderedEmail } from '../../../lib/email';
import { passwordResetEmail, verifyEmail } from './auth';
import { EMAIL_COLORS, escapeHtml, formatEmailTime, renderEmail } from './layout';

const APP_URL = 'http://localhost:3000';
const EVIL = `<script>alert("x")</script> & Sons`;

/** One sample per template, built with hostile text in every free-text field. Later tasks add theirs. */
function samples(name: string): Record<string, RenderedEmail> {
  return {
    passwordReset: passwordResetEmail({ name, url: `${APP_URL}/reset-password?token=abc` }),
    verify: verifyEmail({ name, url: `${APP_URL}/verify-email?token=abc` }),
  };
}

describe('email templates', () => {
  it('escapes HTML in every field', () => {
    for (const [key, email] of Object.entries(samples(EVIL))) {
      expect(email.html, key).not.toContain('<script>');
      expect(email.html, key).toContain('&lt;script&gt;');
      expect(email.html, key).toContain('&amp; Sons');
    }
    expect(escapeHtml(`a<b>&"'`)).toBe('a&lt;b&gt;&amp;&quot;&#39;');
  });

  it('every template has text, subject and an APP_URL link', () => {
    for (const [key, email] of Object.entries(samples('Ali'))) {
      expect(email.subject.length, key).toBeGreaterThan(0);
      expect(email.text, key).toContain(APP_URL);
      expect(email.html, key).toContain(`href="${APP_URL}/`);
      expect(email.text, key).toContain('You get this email because you have an account');
      expect(email.html, key).toContain('<h1');
    }
  });

  it('formats times in the shop time zone', () => {
    // 05:30 UTC is 10:30 AM in Karachi (UTC+5) and 9:30 AM in Dubai (UTC+4).
    expect(formatEmailTime('2026-12-01T05:30:00.000Z', 'Asia/Karachi')).toBe(
      '01 Dec 2026, 10:30 AM',
    );
    expect(formatEmailTime('2026-12-01T05:30:00.000Z', 'Asia/Dubai')).toBe('01 Dec 2026, 9:30 AM');
  });

  it('uses the brand palette and a 600 px shell', () => {
    const { html } = renderEmail({
      subject: 'S',
      heading: 'H',
      paragraphs: ['P'],
      button: { label: 'Go', url: `${APP_URL}/x` },
    });
    expect(html).toContain('max-width:600px');
    expect(html).toContain(EMAIL_COLORS.button);
    expect(html).not.toContain('<img');
  });
});
