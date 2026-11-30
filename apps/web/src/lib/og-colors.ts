/**
 * Hex copies of three design tokens for `ImageResponse`, which renders outside the browser and cannot read CSS
 * variables (same exception as the email `EMAIL_COLORS`). Keep in sync with `--primary`, `--primary-foreground`
 * and `--brand` in `app/globals.css`.
 */
export const OG_COLORS = {
  primary: '#1C1917',
  primaryForeground: '#FFFFFF',
  brand: '#A16207',
  muted: '#D6D3D1',
} as const;
