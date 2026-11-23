import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ReportReviewDialog } from './report-review-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
const post = vi.mocked(api.post);

beforeEach(() => vi.clearAllMocks());

function renderDialog() {
  const onOpenChange = vi.fn();
  const onReported = vi.fn();
  renderWithClient(
    <ReportReviewDialog reviewId="r1" open onOpenChange={onOpenChange} onReported={onReported} />,
  );
  return { onOpenChange, onReported };
}

describe('ReportReviewDialog', () => {
  it('other requires details', async () => {
    renderDialog();
    expect(await screen.findByRole('dialog', { name: 'Report this review' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Other' }));
    expect(screen.getByText('Required for Other.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    expect(screen.getByText('Tell us what is wrong (at least 3 characters)')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('sends reason and details', async () => {
    post.mockResolvedValue({ reported: true });
    const { onOpenChange, onReported } = renderDialog();
    await userEvent.click(await screen.findByRole('radio', { name: 'Fake or not a real visit' }));
    await userEvent.type(screen.getByLabelText('Details'), 'Never visited');
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(onReported).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/v1/reviews/r1/report', {
      reason: 'fake',
      details: 'Never visited',
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalledWith('Thanks. Our team will look at it.');
  });

  it('already reported shows reported state', async () => {
    post.mockRejectedValue(new ApiError(409, 'ALREADY_REPORTED', 'Already reported'));
    const { onReported } = renderDialog();
    await userEvent.click(await screen.findByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(onReported).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith('You already reported this review.');
  });

  it('own review shows a clear toast', async () => {
    post.mockRejectedValue(new ApiError(403, 'FORBIDDEN', "You can't report your own review"));
    const { onReported, onOpenChange } = renderDialog();
    await userEvent.click(await screen.findByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.error).toHaveBeenCalledWith("You can't report your own review.");
    expect(onReported).not.toHaveBeenCalled();
  });
});
