import { ImageResponse } from 'next/og';
import { OG_COLORS } from '@/lib/og-colors';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';

/**
 * The default 1200×630 share image (task 11.2). A plain route instead of `opengraph-image.tsx`: file-based metadata
 * would override the shop pages' own cover images. Static, so it is drawn once at build.
 */
export function GET(): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '80px',
        background: OG_COLORS.primary,
        color: OG_COLORS.primaryForeground,
      }}
    >
      <div style={{ width: 120, height: 8, background: OG_COLORS.brand, marginBottom: 40 }} />
      <div style={{ fontSize: 88, fontWeight: 700, lineHeight: 1.1 }}>Barber Booking</div>
      <div style={{ fontSize: 40, marginTop: 24, color: OG_COLORS.muted }}>
        Book your next haircut in a minute
      </div>
    </div>,
    { width: DEFAULT_OG_IMAGE.width, height: DEFAULT_OG_IMAGE.height },
  );
}
