import { CHAT_DOWN_MESSAGE } from '@barber/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ChatErrorBoundary } from './chat-error-boundary';
import { ChatPanel } from './chat-panel';
import { chatHiddenOn } from './chat-widget';
import { SLOW_DOWN_MESSAGE } from './use-chat';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), post: vi.fn() } };
});
vi.mock('@/lib/queries/auth', () => ({ useMe: () => ({ data: null }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const encoder = new TextEncoder();
const frame = (event: string, data: unknown) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/** A streaming Response whose frames arrive one per chunk. */
function sseResponse(frames: string[]): Response {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const f of frames) controller.enqueue(encoder.encode(f));
        controller.close();
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );
}

const happyFrames = [
  frame('meta', { sessionId: '11111111-1111-4111-8111-111111111111', questionId: 'q1' }),
  frame('token', { text: 'Open My bookings ' }),
  frame('token', { text: 'and press Cancel [1].' }),
  frame('sources', [{ n: 1, title: 'Barber Booking FAQ', url: '/help#doc-1', type: 'kb' }]),
  frame('done', { messageId: 'a1', unanswered: false }),
];

const fetchMock = vi.fn<typeof fetch>();

function renderPanel() {
  return renderWithClient(<ChatPanel open onClose={() => undefined} />);
}

async function ask(text: string) {
  const box = screen.getByLabelText('Your question');
  await userEvent.type(box, text);
  await userEvent.keyboard('{Enter}');
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(api.get).mockResolvedValue({ enabled: true, available: true });
});
afterEach(() => vi.unstubAllGlobals());

describe('ChatPanel', () => {
  it('streams tokens into the bubble and shows source chips with links', async () => {
    fetchMock.mockResolvedValue(sseResponse(happyFrames));
    renderPanel();
    await ask('How do I cancel?');
    expect(await screen.findByText(/Open My bookings and press Cancel/)).toBeInTheDocument();
    const [body] = fetchMock.mock.calls[0]!;
    expect(body).toBe('/api/v1/chat');
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({
      question: 'How do I cancel?',
    });
    const chip = await screen.findByRole('link', { name: /1\. Barber Booking FAQ/ });
    expect(chip).toHaveAttribute('href', '/help#doc-1');
    expect(screen.getByRole('link', { name: 'Source 1: Barber Booking FAQ' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Answer ready');
  });

  it('sends the session id with the next question', async () => {
    fetchMock.mockResolvedValue(sseResponse(happyFrames));
    renderPanel();
    await ask('First?');
    await screen.findByRole('button', { name: 'Helpful' });
    fetchMock.mockResolvedValue(sseResponse(happyFrames));
    await ask('Second?');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string)).toEqual({
      question: 'Second?',
      sessionId: '11111111-1111-4111-8111-111111111111',
    });
  });

  it('thumbs toggle: posts the rating, a second click clears it', async () => {
    fetchMock.mockResolvedValue(sseResponse(happyFrames));
    vi.mocked(api.post).mockResolvedValue({});
    renderPanel();
    await ask('How do I cancel?');
    const up = await screen.findByRole('button', { name: 'Helpful' });
    await userEvent.click(up);
    expect(up).toHaveAttribute('aria-pressed', 'true');
    expect(api.post).toHaveBeenLastCalledWith('/api/v1/chat/messages/a1/rating', {
      sessionId: '11111111-1111-4111-8111-111111111111',
      rating: 1,
    });
    await userEvent.click(up);
    expect(up).toHaveAttribute('aria-pressed', 'false');
    expect(api.post).toHaveBeenLastCalledWith('/api/v1/chat/messages/a1/rating', {
      sessionId: '11111111-1111-4111-8111-111111111111',
      rating: null,
    });
  });

  it('Stop aborts the request', async () => {
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementation((_url, init) => {
      signal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    });
    renderPanel();
    await ask('Slow question?');
    await userEvent.click(await screen.findByRole('button', { name: 'Stop answering' }));
    expect(signal?.aborted).toBe(true);
    expect(await screen.findByText('Stopped.')).toBeInTheDocument();
  });

  it('429 shows the slow-down message with Try again', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x' } }), {
        status: 429,
      }),
    );
    renderPanel();
    await ask('Hello?');
    expect(await screen.findByText(SLOW_DOWN_MESSAGE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('a CHAT_UNAVAILABLE error event says the chatbot is down', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        frame('meta', { sessionId: '11111111-1111-4111-8111-111111111111', questionId: 'q1' }),
        frame('error', { code: 'CHAT_UNAVAILABLE', message: CHAT_DOWN_MESSAGE }),
      ]),
    );
    renderPanel();
    await ask('Hello?');
    expect(await screen.findByText(CHAT_DOWN_MESSAGE)).toBeInTheDocument();
  });

  it('when the status is unavailable the input is disabled and /help is linked', async () => {
    vi.mocked(api.get).mockResolvedValue({ enabled: true, available: false });
    renderPanel();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The chatbot is down right now');
    expect(within(alert).getByRole('link', { name: 'Help centre' })).toHaveAttribute(
      'href',
      '/help',
    );
    expect(screen.getByLabelText('Your question')).toBeDisabled();
    expect(within(alert).getByRole('button', { name: 'Check again' })).toBeInTheDocument();
  });

  it('Enter sends, Shift+Enter adds a line', async () => {
    fetchMock.mockResolvedValue(sseResponse(happyFrames));
    renderPanel();
    const box = screen.getByLabelText('Your question');
    await userEvent.type(box, 'line one');
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(box).toHaveValue('line one\n');
    await userEvent.keyboard('{Enter}');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('keeps the last 10 messages in sessionStorage', async () => {
    renderPanel();
    for (let i = 0; i < 6; i += 1) {
      fetchMock.mockResolvedValueOnce(sseResponse(happyFrames));
      await ask(`Question ${i}?`);
      await waitFor(() =>
        expect(screen.getAllByRole('button', { name: 'Helpful' })).toHaveLength(Math.min(i + 1, 5)),
      );
    }
    const saved = JSON.parse(sessionStorage.getItem('bb-chat')!) as {
      messages: unknown[];
      sessionId: string;
    };
    expect(saved.messages).toHaveLength(10);
    expect(saved.sessionId).toBe('11111111-1111-4111-8111-111111111111');
  });
});

describe('widget isolation', () => {
  it('a throwing panel is caught by the boundary and the page still renders', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Boom(): never {
      throw new Error('boom');
    }
    render(
      <main>
        <h1>Shop page</h1>
        <ChatErrorBoundary>
          <Boom />
        </ChatErrorBoundary>
      </main>,
    );
    expect(screen.getByRole('heading', { name: 'Shop page' })).toBeInTheDocument();
    expect(screen.getByText(CHAT_DOWN_MESSAGE)).toBeInTheDocument();
    spy.mockRestore();
  });

  it('is hidden on /admin and /barber, shown elsewhere', () => {
    expect(chatHiddenOn('/admin')).toBe(true);
    expect(chatHiddenOn('/admin/chatbot')).toBe(true);
    expect(chatHiddenOn('/barber/bookings')).toBe(true);
    expect(chatHiddenOn('/')).toBe(false);
    expect(chatHiddenOn('/shops/fade-studio')).toBe(false);
    expect(chatHiddenOn('/account/bookings')).toBe(false);
    expect(chatHiddenOn('/barbers-guide')).toBe(false);
  });
});
