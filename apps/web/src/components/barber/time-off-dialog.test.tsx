import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { TimeOffDialog } from './time-off-dialog';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const post = vi.mocked(api.post);

const renderDialog = (onOpenChange = vi.fn()) => {
  renderWithClient(
    <TimeOffDialog open onOpenChange={onOpenChange} staff={[]} timezone="Asia/Karachi" />,
  );
  return onOpenChange;
};

function setDates(first: string, last: string) {
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: first } });
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: last } });
}

describe('TimeOffDialog', () => {
  beforeEach(() => {
    post.mockReset();
  });

  it('all day converts to shop time zone midnight', async () => {
    post.mockResolvedValue({ timeOff: {}, overlappingBookings: 0 });
    const onOpenChange = renderDialog();
    setDates('2027-03-10', '2027-03-11');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add time off' }));

    // Asia/Karachi is UTC+5: local midnight is 19:00 UTC the day before.
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/barber/time-off', {
        staffId: null,
        startsAt: '2027-03-09T19:00:00.000Z',
        endsAt: '2027-03-11T19:00:00.000Z',
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows overlap error', async () => {
    post.mockRejectedValue(
      new ApiError(409, 'TIME_OFF_OVERLAP', 'This overlaps time off you already added'),
    );
    const onOpenChange = renderDialog();
    setDates('2027-03-10', '2027-03-10');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add time off' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This overlaps time off you already added.',
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('an empty last day is an error on that field', async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '' } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add time off' }));
    const field = screen.getByLabelText('Last day');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Fill in the start and end.');
    expect(post).not.toHaveBeenCalled();
  });
});
