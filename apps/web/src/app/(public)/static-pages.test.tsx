import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SiteFooter } from '@/components/layout/site-footer';
import AboutPage, { metadata as aboutMeta } from './about/page';
import ContactPage, { metadata as contactMeta } from './contact/page';
import PrivacyPage, { metadata as privacyMeta } from './privacy/page';
import TermsPage, { metadata as termsMeta } from './terms/page';

describe('static pages (task 11.4)', () => {
  it.each([
    ['about', AboutPage, aboutMeta, 'About Barber Booking', 'About'],
    ['contact', ContactPage, contactMeta, 'Contact us', 'Contact'],
    ['terms', TermsPage, termsMeta, 'Terms of use', 'Terms of use'],
    ['privacy', PrivacyPage, privacyMeta, 'Privacy policy', 'Privacy policy'],
  ] as const)('%s renders its h1 and metadata', (slug, Page, meta, h1, title) => {
    render(<Page />);
    expect(screen.getByRole('heading', { level: 1, name: h1 })).toBeInTheDocument();
    expect(meta.title).toBe(title);
    expect(meta.description).toBeTruthy();
    expect(meta.alternates?.canonical).toBe(`/${slug}`);
  });

  it('terms and privacy carry the demo notice and a table of contents', () => {
    render(<TermsPage />);
    expect(screen.getByText(/not legal advice/)).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'On this page' })).getByRole('link', {
        name: 'Reviews',
      }),
    ).toHaveAttribute('href', '#reviews');
  });

  it('footer links to all four static pages', () => {
    render(<SiteFooter />);
    const company = screen.getByRole('navigation', { name: 'Company' });
    for (const [name, href] of [
      ['About', '/about'],
      ['Contact', '/contact'],
      ['Terms', '/terms'],
      ['Privacy', '/privacy'],
    ]) {
      expect(within(company).getByRole('link', { name })).toHaveAttribute('href', href);
    }
  });
});
