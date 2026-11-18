/** Pure time-off rules (spec 3.4 rule 4). Ranges are half-open `[start, end)`. */

export type Range = { start: Date; end: Date };
export type TimeOffEntry = Range & { staffId: string | null };

/** `[a,b)` and `[c,d)` overlap when a < d and c < b. Touching ranges do not overlap. */
export function rangesOverlap(a: Range, b: Range): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

/** Two entries conflict when they overlap and share a staff member, or either one is shop-wide. */
export function timeOffConflicts(a: TimeOffEntry, b: TimeOffEntry): boolean {
  if (!rangesOverlap(a, b)) return false;
  return a.staffId === null || b.staffId === null || a.staffId === b.staffId;
}
