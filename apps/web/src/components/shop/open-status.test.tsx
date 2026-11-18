import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpenStatus } from '@/components/shop/open-status';
import { makePublicShop } from '@/test/fixtures';

const { hours } = makePublicShop();
const DOT = '·';

describe('OpenStatus', () => {
  afterEach(() => vi.useRealTimers());

  it('first render uses server value', () => {
    const html = renderToString(
      <OpenStatus hours={hours} closures={[]} timezone="Asia/Karachi" serverIsOpen />,
    );
    expect(html).toContain('Open now');
    expect(html).not.toContain('closes');
  });

  it('updates after mount', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T07:00:00Z')); // Wed 12:00 in Karachi
    render(<OpenStatus hours={hours} closures={[]} timezone="Asia/Karachi" serverIsOpen={false} />);
    expect(screen.getByText(/Open now/)).toHaveTextContent(`Open now ${DOT} closes 8:00 pm`);
  });

  it('shows next opening when closed', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-21T16:00:00Z')); // Sat 21:00 in Karachi
    render(<OpenStatus hours={hours} closures={[]} timezone="Asia/Karachi" serverIsOpen />);
    expect(screen.getByText(/Closed/)).toHaveTextContent(`Closed ${DOT} opens Mon 10:00 am`);
  });

  it('says today when it opens later today', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-18T03:00:00Z')); // Wed 08:00 in Karachi
    render(<OpenStatus hours={hours} closures={[]} timezone="Asia/Karachi" serverIsOpen />);
    expect(screen.getByText(/Closed/)).toHaveTextContent(`Closed ${DOT} opens today 10:00 am`);
  });
});
