const wholeFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });
const paisaFormat = new Intl.NumberFormat('en-PK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "PKR 1,200" (whole rupees) or "PKR 1,200.50". */
export function formatPrice(value: number): string {
  return `PKR ${(Number.isInteger(value) ? wholeFormat : paisaFormat).format(value)}`;
}

/** "45 min", "1 h", "1 h 15 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Weekdays in display order, Monday first (0 = Sunday, as stored). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** "09:30" → "9:30 am". */
export function formatTimeOfDay(value: string): string {
  const [h = 0, m = 0] = value.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** "4.6", or "New" when the shop has no reviews yet. */
export function formatRating(avg: number, count: number): string {
  return count === 0 ? 'New' : avg.toFixed(1);
}

/** "850 m" below 1 km, else "2.4 km". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/** "Lahore", "Gulberg, Lahore" or "" when both are missing. */
export function formatPlace(area: string | null, city: string | null): string {
  return [area, city].filter(Boolean).join(', ');
}

/** "Ali Hassan" → "AH" (avatar fallback). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
