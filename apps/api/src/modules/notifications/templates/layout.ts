import { formatInTimeZone } from 'date-fns-tz';
import type { RenderedEmail } from '../../../lib/email';

/**
 * Shared email shell (spec 8.1 rule 7). Email clients ignore CSS variables and often web fonts, so this is the
 * **only** place the CLAUDE.md §5 light-palette hex values are copied. Table layout, inline styles, 600 px max.
 */
export const EMAIL_COLORS = {
  background: '#FAFAF9',
  card: '#FFFFFF',
  text: '#0C0A09',
  mutedText: '#57534E',
  header: '#1C1917',
  headerText: '#FFFFFF',
  button: '#A16207',
  buttonText: '#FFFFFF',
  border: '#D6D3D1',
} as const;

const HEADING_FONT = "'Playfair Display', Georgia, serif";
const BODY_FONT = 'Inter, Arial, sans-serif';
const FOOTER = 'You get this email because you have an account at Barber Booking.';

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Every interpolated value goes through this. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** `DD MMM YYYY, h:mm a` in the shop time zone (ARCHITECTURE §12). */
export function formatEmailTime(iso: string, timezone: string): string {
  return formatInTimeZone(iso, timezone, 'dd MMM yyyy, h:mm a');
}

/** `APP_URL` + a relative path. */
export function appLink(appUrl: string, path: string): string {
  return new URL(path, appUrl).toString();
}

export type EmailDetail = { label: string; value: string };

export type LayoutInput = {
  subject: string;
  heading: string;
  /** Plain-text paragraphs; escaped here. */
  paragraphs: string[];
  /** Label/value rows (shop, time, price…); escaped here. */
  details?: EmailDetail[];
  button: { label: string; url: string };
  /** An optional secondary link under the button (e.g. directions). */
  secondaryLink?: { label: string; url: string };
};

function detailsTable(details: EmailDetail[]): string {
  const rows = details
    .map(
      (d) =>
        `<tr><td style="padding:6px 12px 6px 0;color:${EMAIL_COLORS.mutedText};font-size:14px;vertical-align:top;white-space:nowrap;">${escapeHtml(d.label)}</td>` +
        `<td style="padding:6px 0;color:${EMAIL_COLORS.text};font-size:15px;font-weight:600;">${escapeHtml(d.value)}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:16px 0;border-top:1px solid ${EMAIL_COLORS.border};border-bottom:1px solid ${EMAIL_COLORS.border};">${rows}</table>`;
}

/** Renders the HTML and the plain-text part from the same input. */
export function renderEmail(input: LayoutInput): RenderedEmail {
  const paragraphs = input.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:${EMAIL_COLORS.text};">${escapeHtml(p)}</p>`,
    )
    .join('');
  const details = input.details?.length ? detailsTable(input.details) : '';
  const button =
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 8px;"><tr>` +
    `<td style="border-radius:10px;background:${EMAIL_COLORS.button};">` +
    `<a href="${escapeHtml(input.button.url)}" style="display:inline-block;padding:14px 24px;min-height:16px;line-height:16px;font-family:${BODY_FONT};font-size:16px;font-weight:600;color:${EMAIL_COLORS.buttonText};text-decoration:none;border-radius:10px;">${escapeHtml(input.button.label)}</a>` +
    `</td></tr></table>`;
  const secondary = input.secondaryLink
    ? `<p style="margin:8px 0 0;font-size:14px;"><a href="${escapeHtml(input.secondaryLink.url)}" style="color:${EMAIL_COLORS.button};">${escapeHtml(input.secondaryLink.label)}</a></p>`
    : '';

  const html =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${escapeHtml(input.subject)}</title></head>` +
    `<body style="margin:0;padding:0;background:${EMAIL_COLORS.background};font-family:${BODY_FONT};">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:${EMAIL_COLORS.background};"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:${EMAIL_COLORS.card};border:1px solid ${EMAIL_COLORS.border};border-radius:12px;overflow:hidden;">` +
    `<tr><td style="background:${EMAIL_COLORS.header};padding:16px 24px;font-family:${HEADING_FONT};font-size:20px;font-weight:700;color:${EMAIL_COLORS.headerText};">Barber Booking</td></tr>` +
    `<tr><td style="padding:24px;">` +
    `<h1 style="margin:0 0 16px;font-family:${HEADING_FONT};font-size:24px;line-height:1.3;color:${EMAIL_COLORS.text};">${escapeHtml(input.heading)}</h1>` +
    paragraphs +
    details +
    button +
    secondary +
    `</td></tr>` +
    `<tr><td style="padding:16px 24px;border-top:1px solid ${EMAIL_COLORS.border};font-size:13px;line-height:1.5;color:${EMAIL_COLORS.mutedText};">${FOOTER}</td></tr>` +
    `</table></td></tr></table></body></html>`;

  const text = [
    input.heading,
    '',
    ...input.paragraphs.flatMap((p) => [p, '']),
    ...(input.details?.length ? [...input.details.map((d) => `${d.label}: ${d.value}`), ''] : []),
    `${input.button.label}: ${input.button.url}`,
    ...(input.secondaryLink ? [`${input.secondaryLink.label}: ${input.secondaryLink.url}`] : []),
    '',
    '--',
    FOOTER,
  ].join('\n');

  return { subject: input.subject, html, text };
}
