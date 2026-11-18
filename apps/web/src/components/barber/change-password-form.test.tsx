import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ChangePasswordForm } from './change-password-form';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn() } };
});

const post = vi.mocked(api.post);

async function fill(current: string, next: string, confirm = next) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Current password'), current);
  await user.type(screen.getByLabelText('New password'), next);
  await user.type(screen.getByLabelText('Confirm new password'), confirm);
  await user.click(screen.getByRole('button', { name: 'Change password' }));
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    post.mockReset();
  });

  it('shows wrong password error under current field', async () => {
    post.mockRejectedValue(
      new ApiError(400, 'WRONG_PASSWORD', 'Your current password is incorrect'),
    );
    renderWithClient(<ChangePasswordForm />);
    await fill('oldpass123', 'newpass456');

    expect(await screen.findByText('Your current password is incorrect')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Current password')).toHaveFocus();
  });

  it('sends only current and new password', async () => {
    post.mockResolvedValue({ message: 'ok' });
    renderWithClient(<ChangePasswordForm />);
    await fill('oldpass123', 'newpass456');

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/auth/change-password', {
        currentPassword: 'oldpass123',
        newPassword: 'newpass456',
      }),
    );
  });

  it('rejects a confirmation that does not match', async () => {
    renderWithClient(<ChangePasswordForm />);
    await fill('oldpass123', 'newpass456', 'newpass457');
    expect(await screen.findByText('The passwords do not match')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});
