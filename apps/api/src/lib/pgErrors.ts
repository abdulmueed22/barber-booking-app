/** Drizzle wraps driver errors; walk a short `cause` chain to find the Postgres error. */
function pgError(error: unknown): { code?: unknown; constraint?: unknown } | undefined {
  let current: unknown = error;
  for (let i = 0; i < 3 && current && typeof current === 'object'; i += 1) {
    const { code } = current as { code?: unknown };
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) {
      return current;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** True when `error` is a unique violation (23505) on the named constraint. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const pg = pgError(error);
  return pg?.code === '23505' && pg.constraint === constraint;
}

/** True when `error` is an exclusion violation (23P01) on the named constraint, e.g. `no_staff_overlap`. */
export function isExclusionViolation(error: unknown, constraint: string): boolean {
  const pg = pgError(error);
  return pg?.code === '23P01' && pg.constraint === constraint;
}
