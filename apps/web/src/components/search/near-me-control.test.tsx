import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NearMeControl, roundCoordinate } from '@/components/search/near-me-control';
import { SearchNavigationProvider } from '@/components/search/search-navigation';
import { paramsToSearchQuery } from '@/lib/shop-search';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

type Success = (p: { coords: { latitude: number; longitude: number } }) => void;
type Failure = (e: { code: number; PERMISSION_DENIED: number }) => void;

function mockGeolocation(impl: (ok: Success, fail: Failure) => void) {
  const getCurrentPosition = vi.fn(impl);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}

function renderWith(query = 'city=Lahore') {
  return render(
    <SearchNavigationProvider state={paramsToSearchQuery(new URLSearchParams(query))}>
      <NearMeControl />
    </SearchNavigationProvider>,
  );
}

describe('NearMeControl', () => {
  beforeEach(() => router.push.mockReset());
  afterEach(() => {
    // jsdom has no geolocation by default; remove the mock again.
    delete (navigator as unknown as Record<string, unknown>).geolocation;
  });

  it('rounds coordinates to 3 decimals', () => {
    expect(roundCoordinate(31.520449)).toBe(31.52);
    expect(roundCoordinate(74.35871)).toBe(74.359);
  });

  it('pushes rounded coordinates radius 5 and distance sort', async () => {
    const get = mockGeolocation((ok) =>
      ok({ coords: { latitude: 31.520449, longitude: 74.35871 } }),
    );
    renderWith();
    expect(get).not.toHaveBeenCalled(); // never on page load
    await userEvent.click(screen.getByRole('button', { name: 'Near me' }));
    expect(router.push).toHaveBeenCalledWith(
      '/shops?city=Lahore&lat=31.52&lng=74.359&radiusKm=5&sort=distance',
      { scroll: false },
    );
  });

  it('permission denied shows message', async () => {
    mockGeolocation((_ok, fail) => fail({ code: 1, PERMISSION_DENIED: 1 }));
    renderWith();
    await userEvent.click(screen.getByRole('button', { name: 'Near me' }));
    expect(screen.getByRole('status')).toHaveTextContent('Location is turned off');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('timeout shows retry message', async () => {
    mockGeolocation((_ok, fail) => fail({ code: 3, PERMISSION_DENIED: 1 }));
    renderWith();
    await userEvent.click(screen.getByRole('button', { name: 'Near me' }));
    expect(screen.getByRole('status')).toHaveTextContent("We couldn't find your location");
  });

  it('hidden without geolocation', () => {
    const { container } = renderWith();
    expect(container).toBeEmptyDOMElement();
  });

  it('radius select changes radiusKm', async () => {
    mockGeolocation(() => undefined);
    renderWith('lat=31.52&lng=74.359&radiusKm=5&sort=distance');
    await userEvent.selectOptions(screen.getByLabelText('Distance'), '2');
    expect(router.push).toHaveBeenCalledWith(
      '/shops?lat=31.52&lng=74.359&radiusKm=2&sort=distance',
      { scroll: false },
    );
  });
});
