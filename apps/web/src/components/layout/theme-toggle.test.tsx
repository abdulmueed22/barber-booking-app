import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'next-themes';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SkipLink } from './skip-link';
import { ThemeToggle } from './theme-toggle';

const wrap = (ui: React.ReactNode) => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
    {ui}
  </ThemeProvider>
);

describe('ThemeToggle (task 11.3)', () => {
  it('toggles the theme and the label', async () => {
    render(wrap(<ThemeToggle />));
    const button = await screen.findByRole('button', { name: 'Switch to dark theme' });
    await userEvent.click(button);
    expect(
      await screen.findByRole('button', { name: 'Switch to light theme' }),
    ).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('renders a placeholder before mount', () => {
    const html = renderToString(wrap(<ThemeToggle />));
    expect(html).not.toContain('<button');
    expect(html).toContain('aria-hidden="true"');
  });
});

describe('SkipLink', () => {
  it('is the first focusable element and targets #main', async () => {
    render(
      <>
        <SkipLink />
        <button type="button">Menu</button>
        <main id="main">Content</main>
      </>,
    );
    await userEvent.tab();
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute('href', '#main');
  });
});
