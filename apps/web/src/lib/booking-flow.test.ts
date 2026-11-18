import { describe, expect, it } from 'vitest';
import { makePublicShop } from '@/test/fixtures';
import {
  bookAgainHref,
  dateStripDays,
  effectiveStaffId,
  flowHref,
  parseFlowParams,
  partOfDay,
} from './booking-flow';

const TODAY = '2030-01-07'; // Monday
const shop = makePublicShop({
  services: [
    {
      id: 's1',
      name: 'Haircut',
      description: null,
      durationMin: 30,
      price: 800,
      categoryId: null,
      categoryName: null,
      staffIds: ['a', 'b'],
    },
    {
      id: 's2',
      name: 'Beard',
      description: null,
      durationMin: 15,
      price: 450,
      categoryId: null,
      categoryName: null,
      staffIds: ['b'],
    },
  ],
  staff: [
    { id: 'a', name: 'Ali', photoUrl: null, serviceIds: ['s1'] },
    { id: 'b', name: 'Bilal', photoUrl: null, serviceIds: ['s1', 's2'] },
  ],
});
const parse = (query: string) => parseFlowParams(new URLSearchParams(query), shop, TODAY);

describe('parseFlowParams', () => {
  it('parses services, staff and date from the URL', () => {
    expect(parse('services=s1&staff=a&date=2030-01-09&step=3')).toEqual({
      state: { serviceIds: ['s1'], staff: 'a', date: '2030-01-09', step: 3 },
      dropped: false,
    });
  });

  it('drops unknown service ids and opens step 1 with a notice', () => {
    expect(parse('services=s1,gone&step=3')).toEqual({
      state: { serviceIds: ['s1'], staff: 'any', date: null, step: 1 },
      dropped: true,
    });
  });

  it('drops a date outside the window', () => {
    expect(parse('services=s1&date=2030-01-06').state.date).toBeNull();
    expect(parse('services=s1&date=2030-02-07').state.date).toBeNull();
    expect(parse('services=s1&date=2030-02-06').state.date).toBe('2030-02-06');
    expect(parse('services=s1&date=nonsense').state.date).toBeNull();
  });

  it('falls back to any staff when the staff does not offer every service', () => {
    expect(parse('services=s1,s2&staff=a').state.staff).toBe('any');
  });

  it('opens step 1 without services and keeps step 4 for the flow to cap', () => {
    expect(parse('step=3').state.step).toBe(1);
    expect(parse('services=s1&step=4').state.step).toBe(4);
    expect(parse('services=s1&step=9').state.step).toBe(1);
  });

  it('book again opens on step 3 when every service is still bookable', () => {
    const href = bookAgainHref({
      shop: {
        id: 'shop1',
        slug: 'fade-studio',
        name: 'x',
        logoUrl: null,
        city: null,
        area: null,
        timezone: 'Asia/Karachi',
      },
      services: [{ serviceId: 's1', name: 'Haircut', price: 800, durationMin: 30 }],
      staff: { id: 'b', name: 'Bilal' },
    });
    expect(href).toBe('/book/fade-studio?services=s1&staff=b&step=3');
    expect(parse(href.split('?')[1]!).state).toEqual({
      serviceIds: ['s1'],
      staff: 'b',
      date: null,
      step: 3,
    });
  });

  it('book again drops a removed service and shows the notice', () => {
    const { state, dropped } = parse('services=s1,removed&staff=b&step=3');
    expect(dropped).toBe(true);
    expect(state.step).toBe(1);
    expect(state.serviceIds).toEqual(['s1']);
  });
});

describe('flow helpers', () => {
  it('flowHref round-trips through parseFlowParams', () => {
    const state = { serviceIds: ['s1', 's2'], staff: 'b', date: '2030-01-08', step: 3 as const };
    const href = flowHref('fade-studio', state);
    expect(parse(href.split('?')[1]!).state).toEqual(state);
  });

  it('effectiveStaffId picks the only eligible staff, else the choice', () => {
    expect(effectiveStaffId(shop, { serviceIds: ['s2'], staff: 'any' })).toBe('b');
    expect(effectiveStaffId(shop, { serviceIds: ['s1'], staff: 'any' })).toBeNull();
    expect(effectiveStaffId(shop, { serviceIds: ['s1'], staff: 'a' })).toBe('a');
  });

  it('dateStripDays marks closed weekdays and full-day closures', () => {
    const withClosure = makePublicShop({
      closures: [
        {
          startsAt: '2030-01-08T00:00:00+05:00',
          endsAt: '2030-01-09T00:00:00+05:00',
          reason: 'Holiday',
        },
      ],
    });
    const days = dateStripDays(withClosure, TODAY);
    expect(days).toHaveLength(31);
    expect(days[0]).toEqual({ date: '2030-01-07', weekday: 1, closed: false });
    expect(days[1]!.closed).toBe(true); // full-day closure
    expect(days.find((d) => d.date === '2030-01-13')!.closed).toBe(true); // Sunday
    expect(days.at(-1)!.date).toBe('2030-02-06');
  });

  it('partOfDay splits morning, afternoon and evening', () => {
    expect([11, 12, 16, 17].map(partOfDay)).toEqual([
      'Morning',
      'Afternoon',
      'Afternoon',
      'Evening',
    ]);
  });
});
