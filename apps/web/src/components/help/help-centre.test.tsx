import type { HelpDocument } from '@barber/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_CHAT_EVENT } from '@/components/chat/chat-widget';
import { HelpCentre } from './help-centre';
import { parseFaq } from './parse-faq';

vi.mock('next/navigation', () => ({ usePathname: () => '/help' }));

/** Text as unpdf extracts it from the Q&A PDF: wrapped lines and section headings. */
const pdfText = [
  'Barber Booking - Questions and Answers',
  'Frequently asked questions about booking barbers.',
  'Booking an appointment',
  'Q: How do I book an appointment?',
  'A: Open a shop page and click Book now. You need to be logged in',
  'as a customer with a verified email.',
  'Q: Do I pay online?',
  'A: No. You pay the shop directly.',
  'Cancelling and rescheduling',
  'Q: How do I cancel a booking?',
  'A: Go to My bookings and click Cancel until 2 hours before.',
].join('\n');

const doc = (over: Partial<HelpDocument>): HelpDocument => ({
  id: 'd1',
  title: 'Barber Booking - Questions and Answers',
  content: pdfText,
  updatedAt: '2026-11-26T10:00:00.000Z',
  ...over,
});

afterEach(() => {
  window.location.hash = '';
});

describe('parseFaq', () => {
  it('splits Q&A text into sections and entries, joining wrapped answer lines', () => {
    expect(parseFaq(pdfText)).toEqual([
      {
        heading: 'Booking an appointment',
        entries: [
          {
            question: 'How do I book an appointment?',
            answer:
              'Open a shop page and click Book now. You need to be logged in as a customer with a verified email.',
          },
          { question: 'Do I pay online?', answer: 'No. You pay the shop directly.' },
        ],
      },
      {
        heading: 'Cancelling and rescheduling',
        entries: [
          {
            question: 'How do I cancel a booking?',
            answer: 'Go to My bookings and click Cancel until 2 hours before.',
          },
        ],
      },
    ]);
  });

  it('returns null for text that is not a Q&A list', () => {
    expect(parseFaq('# Policies\n\nWe keep your data safe.')).toBeNull();
  });
});

describe('HelpCentre', () => {
  it('renders one accordion item per question and per plain document', async () => {
    render(
      <HelpCentre
        docs={[
          doc({}),
          doc({ id: 'd2', title: 'Privacy policy', content: '# Privacy\n\nWe never sell data.' }),
        ]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Booking an appointment' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How do I cancel a booking?' })).toBeInTheDocument();
    const privacy = screen.getByRole('button', { name: 'Privacy policy' });
    await userEvent.click(privacy);
    // Markdown headings move down a level, so the page keeps one h1.
    expect(await screen.findByRole('heading', { level: 3, name: 'Privacy' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('4 answers');
  });

  it('search filters the answers and announces the count', async () => {
    render(<HelpCentre docs={[doc({})]} />);
    await userEvent.type(screen.getByLabelText('Search help'), 'cancel');
    expect(screen.getByRole('status')).toHaveTextContent('1 answer found');
    expect(screen.queryByRole('button', { name: 'Do I pay online?' })).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Search help'));
    await userEvent.type(screen.getByLabelText('Search help'), 'zzz');
    expect(screen.getByText(/No answers match/)).toBeInTheDocument();
  });

  it('a #doc-<id> link opens a plain document', async () => {
    window.location.hash = '#doc-d2';
    Element.prototype.scrollIntoView = vi.fn();
    render(
      <HelpCentre docs={[doc({ id: 'd2', title: 'Payments', content: 'You pay at the shop.' })]} />,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Payments' })).toHaveAttribute(
        'aria-expanded',
        'true',
      ),
    );
    expect(
      within(document.getElementById('doc-d2')!).getByText('You pay at the shop.'),
    ).toBeVisible();
  });

  it('shows the empty and error states, and Ask the assistant opens the chat', async () => {
    const { rerender } = render(<HelpCentre docs={[]} />);
    expect(screen.getByText('Help articles are coming soon.')).toBeInTheDocument();
    const listener = vi.fn();
    window.addEventListener(OPEN_CHAT_EVENT, listener);
    await userEvent.click(screen.getByRole('button', { name: 'Ask the assistant' }));
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener(OPEN_CHAT_EVENT, listener);
    rerender(<HelpCentre docs={null} />);
    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
  });
});
