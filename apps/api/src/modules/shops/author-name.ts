/**
 * Public reviewer name: first word plus the initial of the last word ("Ali Hassan" → "Ali H.").
 * One word stays as it is. Full names and contact details are never public (spec 4.2 rule 8).
 */
export function authorName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (first === undefined) return 'Customer';
  if (words.length === 1) return first;
  const last = words[words.length - 1] ?? '';
  const initial = Array.from(last)[0] ?? '';
  return `${first} ${initial.toUpperCase()}.`;
}
