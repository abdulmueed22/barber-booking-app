/** `%q%` for ILIKE with `%`, `_` and `\` escaped (Postgres' default LIKE escape is `\`). */
export function containsPattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
