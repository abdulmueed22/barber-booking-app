import Image from 'next/image';

/**
 * The app logo: a barber on a white disc, so its dark outlines stay visible on the charcoal header
 * and in dark mode. Decorative: it always sits next to the "Barber Booking" wordmark.
 */
export function LogoMark({
  size = 36,
  className = '',
  priority = false,
}: {
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      // Local files skip resizing (the custom loader only resizes Cloudinary), so small marks use a 96 px file.
      src={size <= 48 ? '/illustrations/logo-sm.png' : '/illustrations/logo.png'}
      alt=""
      width={size}
      height={size}
      priority={priority}
      className={`shrink-0 rounded-full ${className}`}
    />
  );
}
