/**
 * Placeholder images for demo shops, from Cloudinary's public `demo` cloud.
 * Each URL was checked to return 200 (image/jpeg) when the seed was written (2026-11-17).
 * They have no `public_id` in our account, so deleting them never calls Cloudinary.
 * Re-seed with your own Cloudinary uploads after task 3.1 if you prefer.
 * Logos are left null (the UI shows initials): the demo cloud has no neutral logo images.
 */
const DEMO = 'https://res.cloudinary.com/demo/image/upload';

export const COVER_IMAGES = [
  `${DEMO}/cld-sample.jpg`,
  `${DEMO}/cld-sample-2.jpg`,
  `${DEMO}/cld-sample-3.jpg`,
  `${DEMO}/cld-sample-4.jpg`,
  `${DEMO}/cld-sample-5.jpg`,
  `${DEMO}/sample.jpg`,
] as const;

export const GALLERY_IMAGES = [
  `${DEMO}/samples/chair.jpg`,
  `${DEMO}/samples/chair-and-coffee-table.jpg`,
  `${DEMO}/samples/man-portrait.jpg`,
  `${DEMO}/samples/people/smiling-man.jpg`,
  `${DEMO}/samples/man-on-a-street.jpg`,
  `${DEMO}/samples/look-up.jpg`,
  `${DEMO}/samples/upscale-face-1.jpg`,
  `${DEMO}/samples/people/jazz.jpg`,
] as const;

export const STAFF_IMAGES = [
  `${DEMO}/samples/man-portrait.jpg`,
  `${DEMO}/samples/people/smiling-man.jpg`,
  `${DEMO}/samples/upscale-face-1.jpg`,
] as const;
