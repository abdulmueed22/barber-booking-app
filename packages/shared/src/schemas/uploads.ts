import { z } from 'zod';

export const UPLOAD_PURPOSES = ['logo', 'cover', 'gallery', 'staff'] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
/** Cloudinary format names. */
export const IMAGE_FORMATS = ['jpg', 'png', 'webp'] as const;
/** Browser MIME types for the same formats (the file input's `accept`). */
export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const GALLERY_MAX = 10;

export const uploadSignatureSchema = z.object({ purpose: z.enum(UPLOAD_PURPOSES) }).strict();
export type UploadSignatureBody = z.output<typeof uploadSignatureSchema>;

/** Body of every "save this uploaded image" call. The API looks the asset up itself. */
export const savedImageSchema = z.object({ publicId: z.string().min(1).max(255) }).strict();
export type SavedImageBody = z.output<typeof savedImageSchema>;
