import type { ShopHoursDay } from '@barber/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { HoursEditor } from './hours-editor';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, put: vi.fn() } };
});

const put = vi.mocked(api.put);

const defaults: ShopHoursDay[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) =>
  weekday === 0
    ? { weekday, isClosed: true, opensAt: null, closesAt: null }
    : { weekday, isClosed: false, opensAt: '10:00', closesAt: '20:00' },
);

const renderEditor = () =>
  renderWithClient(
    <HoursEditor hours={defaults} actions={() => <Button type="submit">Save hours</Button>} />,
  );

describe('HoursEditor', () => {
  beforeEach(() => {
    put.mockReset();
  });

  it('lists Monday first and shows closed days', () => {
    renderEditor();
    const switches = screen.getAllByRole('switch');
    expect(switches[0]).toHaveAccessibleName('Open on Monday');
    expect(switches[6]).toHaveAccessibleName('Open on Sunday');
    expect(screen.getByText('Closed')).toBeInTheDocument();
  });

  it('shows error when closing before opening', async () => {
    renderEditor();
    fireEvent.change(screen.getByLabelText('Monday closing time'), { target: { value: '09:00' } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save hours' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Closing time must be after opening time',
    );
    expect(put).not.toHaveBeenCalled();
  });

  it('copy Monday fills weekdays', async () => {
    put.mockImplementation((_path, body) => Promise.resolve(body as { hours: ShopHoursDay[] }));
    renderEditor();
    fireEvent.change(screen.getByLabelText('Monday opening time'), { target: { value: '09:00' } });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Copy Monday to all weekdays' }));

    expect(screen.getByLabelText('Friday opening time')).toHaveValue('09:00');
    expect(screen.getByLabelText('Saturday opening time')).toHaveValue('10:00');

    await user.click(screen.getByRole('button', { name: 'Save hours' }));
    await waitFor(() => expect(put).toHaveBeenCalled());
    const sent = (put.mock.calls[0]![1] as { hours: ShopHoursDay[] }).hours;
    expect(sent.find((d) => d.weekday === 3)).toEqual({
      weekday: 3,
      isClosed: false,
      opensAt: '09:00',
      closesAt: '20:00',
    });
  });

  it('opening a closed day fills default times', async () => {
    renderEditor();
    await userEvent.setup().click(screen.getByRole('switch', { name: 'Open on Sunday' }));
    expect(screen.getByLabelText('Sunday opening time')).toHaveValue('10:00');
  });
});
