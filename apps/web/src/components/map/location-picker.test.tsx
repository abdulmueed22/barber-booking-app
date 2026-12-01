import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { LocationPicker } from './location-picker';
import type { LatLng } from './location-picker-map';

vi.mock('next/dynamic', () => ({
  default: () =>
    function MapStub({ value }: { value: LatLng | null }) {
      return <div data-testid="map">{value ? `${value.lat},${value.lng}` : 'no pin'}</div>;
    },
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const get = vi.mocked(api.get);

function Harness({ onChange }: { onChange: (value: LatLng) => void }) {
  const [value, setValue] = useState<LatLng | null>(null);
  return (
    <LocationPicker
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      address="5 Mall Road"
      city="Lahore"
    />
  );
}

describe('LocationPicker', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('typing coordinates calls onChange', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Latitude'), { target: { value: '31.5' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Longitude'), { target: { value: '74.3' } });

    expect(onChange).toHaveBeenCalledWith({ lat: 31.5, lng: 74.3 });
    expect(screen.getByTestId('map')).toHaveTextContent('31.5,74.3');
    expect(screen.getByLabelText('Longitude')).toHaveValue('74.3');
  });

  it('keeps typed text when the form hands back a copy of the point (react-hook-form)', async () => {
    function CopyingHarness() {
      const [value, setValue] = useState<LatLng | null>(null);
      return (
        <LocationPicker
          value={value}
          onChange={(next) => setValue({ ...next })}
          address="5 Mall Road"
          city="Lahore"
        />
      );
    }
    const user = userEvent.setup();
    render(<CopyingHarness />);
    await user.type(screen.getByLabelText('Latitude'), '31.5161');
    await user.type(screen.getByLabelText('Longitude'), '74.3429');

    expect(screen.getByLabelText('Longitude')).toHaveValue('74.3429');
    expect(screen.getByLabelText('Latitude')).toHaveValue('31.5161');
    expect(screen.getByTestId('map')).toHaveTextContent('31.5161,74.3429');
  });

  it('single result moves pin', async () => {
    get.mockResolvedValue({ results: [{ lat: 31.55, lng: 74.34, displayName: 'Mall Road' }] });
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Find on map' }));

    expect(get).toHaveBeenCalledWith(
      `/api/v1/geocode?q=${encodeURIComponent('5 Mall Road, Lahore')}`,
    );
    expect(onChange).toHaveBeenCalledWith({ lat: 31.55, lng: 74.34 });
    expect(screen.getByLabelText('Latitude')).toHaveValue('31.550000');
  });

  it('several results show a choice', async () => {
    get.mockResolvedValue({
      results: [
        { lat: 31.55, lng: 74.34, displayName: 'Mall Road, Lahore' },
        { lat: 33.6, lng: 73.0, displayName: 'Mall Road, Rawalpindi' },
      ],
    });
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Find on map' }));
    await user.click(await screen.findByRole('button', { name: 'Mall Road, Rawalpindi' }));

    expect(onChange).toHaveBeenCalledWith({ lat: 33.6, lng: 73.0 });
  });

  it('503 shows manual fallback message', async () => {
    get.mockRejectedValue(new ApiError(503, 'GEOCODE_UNAVAILABLE', 'down'));
    render(<Harness onChange={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Find on map' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Map search is unavailable right now. Drag the pin or enter the coordinates.',
    );
  });
});
