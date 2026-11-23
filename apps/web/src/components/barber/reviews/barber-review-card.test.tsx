import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeBarberReview } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BarberReviewCard } from './barber-review-card';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }),
);
vi.mock('sonner', () => ({ toast }));
const post = vi.mocked(api.post);
const patch = vi.mocked(api.patch);
const TZ = 'Asia/Karachi';

beforeEach(() => vi.clearAllMocks());

describe('BarberReviewCard', () => {
  it('reply form posts and shows the reply', async () => {
    post.mockResolvedValue(
      makeBarberReview({
        barberReply: 'Thanks Sana!',
        barberRepliedAt: '2030-01-08T10:00:00.000Z',
        canReply: false,
        canEditReply: true,
      }),
    );
    renderWithClient(<BarberReviewCard review={makeBarberReview()} timezone={TZ} />);
    expect(screen.getByText('Sana Malik')).toBeInTheDocument();
    expect(screen.getByText('Fade with Ali · 07 Jan')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reply to Sana Malik' }));
    expect(screen.getByLabelText('Your public reply')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Your public reply'), 'Thanks Sana!');
    await userEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Reply posted'));
    expect(post).toHaveBeenCalledWith('/api/v1/barber/reviews/br-1/reply', {
      reply: 'Thanks Sana!',
    });
  });

  it('the form closes as soon as the reply is sent', async () => {
    post.mockReturnValue(new Promise(() => {}));
    renderWithClient(<BarberReviewCard review={makeBarberReview()} timezone={TZ} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reply to Sana Malik' }));
    await userEvent.type(screen.getByLabelText('Your public reply'), 'Thanks Sana!');
    await userEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(post).toHaveBeenCalled();
    expect(screen.queryByLabelText('Your public reply')).not.toBeInTheDocument();
  });

  it('a reply under 2 characters is refused before sending', async () => {
    renderWithClient(<BarberReviewCard review={makeBarberReview()} timezone={TZ} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reply to Sana Malik' }));
    await userEvent.type(screen.getByLabelText('Your public reply'), 'k');
    await userEvent.click(screen.getByRole('button', { name: 'Post reply' }));
    expect(screen.getByText('Write at least 2 characters')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('hidden review has no reply action', () => {
    renderWithClient(
      <BarberReviewCard
        review={makeBarberReview({ isHidden: true, canReply: false })}
        timezone={TZ}
      />,
    );
    expect(screen.getByText('Hidden by a moderator')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reply/ })).not.toBeInTheDocument();
  });

  it('edit reply prefills', async () => {
    patch.mockResolvedValue(makeBarberReview({ barberReply: 'Thanks a lot', canEditReply: true }));
    renderWithClient(
      <BarberReviewCard
        review={makeBarberReview({
          barberReply: 'Thanks',
          barberRepliedAt: '2030-01-08T10:00:00.000Z',
          canReply: false,
          canEditReply: true,
        })}
        timezone={TZ}
      />,
    );
    expect(screen.getByText('Your reply')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit reply to Sana Malik' }));
    expect(screen.getByLabelText('Your public reply')).toHaveValue('Thanks');
    await userEvent.type(screen.getByLabelText('Your public reply'), ' a lot');
    await userEvent.click(screen.getByRole('button', { name: 'Save reply' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Reply updated'));
    expect(patch).toHaveBeenCalledWith('/api/v1/barber/reviews/br-1/reply', {
      reply: 'Thanks a lot',
    });
  });
});
