import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { ConfirmActionDialog } from './confirm-action-dialog';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const reason = { label: 'Reason', hint: 'The barber sees this reason.', min: 10, max: 500 };

function setup(onConfirm: (reason: string | undefined) => Promise<unknown>) {
  const onOpenChange = vi.fn();
  render(
    <ConfirmActionDialog
      open
      onOpenChange={onOpenChange}
      title="Reject this shop?"
      description="The owner is emailed."
      confirmLabel="Reject shop"
      destructive
      reason={reason}
      successMessage="Shop rejected"
      onConfirm={onConfirm}
    />,
  );
  return { onOpenChange };
}

describe('ConfirmActionDialog', () => {
  it('requires the reason before confirming', async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    setup(onConfirm);
    await userEvent.click(screen.getByRole('button', { name: 'Reject shop' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Use at least 10 characters')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Reason'), '  Photos are not of a real shop  ');
    await userEvent.click(screen.getByRole('button', { name: 'Reject shop' }));
    expect(onConfirm).toHaveBeenCalledWith('Photos are not of a real shop');
    expect(toast.success).toHaveBeenCalledWith('Shop rejected');
  });

  it('keeps the dialog open on API error', async () => {
    const onConfirm = vi.fn(() =>
      Promise.reject(new ApiError(409, 'INVALID_SHOP_STATUS', 'This shop is already approved')),
    );
    const { onOpenChange } = setup(onConfirm);
    await userEvent.type(screen.getByLabelText('Reason'), 'Not a real barber shop');
    await userEvent.click(screen.getByRole('button', { name: 'Reject shop' }));
    expect(toast.error).toHaveBeenCalledWith('This shop is already approved');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});
