import type { UploadSignature } from '@barber/shared';
import { IMAGE_MAX_BYTES, IMAGE_MIME_TYPES } from '@barber/shared';

/** Client-side file check before any request. Returns an error message, or null when the file is fine. */
export function checkImageFile(file: File): string | null {
  if (!(IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return 'Use a JPG, PNG or WebP image';
  }
  if (file.size > IMAGE_MAX_BYTES) return 'This image is larger than 5 MB';
  return null;
}

export class UploadAbortedError extends Error {
  override name = 'UploadAbortedError';
}

type UploadOptions = { onProgress?: (percent: number) => void; signal?: AbortSignal };

/**
 * Uploads straight to Cloudinary with a server-made signature (ARCHITECTURE §9).
 * XMLHttpRequest instead of fetch, so the progress bar can show real percentages.
 */
export function uploadToCloudinary(
  file: File,
  signature: UploadSignature,
  { onProgress, signal }: UploadOptions = {},
): Promise<{ publicId: string }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('file', file);
    form.append('api_key', signature.apiKey);
    form.append('timestamp', String(signature.timestamp));
    form.append('folder', signature.folder);
    form.append('allowed_formats', signature.allowedFormats);
    form.append('signature', signature.signature);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body: { public_id?: unknown; error?: { message?: unknown } } = {};
      try {
        body = JSON.parse(xhr.responseText) as typeof body;
      } catch {
        // Not JSON: fall through to the generic message.
      }
      if (xhr.status >= 200 && xhr.status < 300 && typeof body.public_id === 'string') {
        resolve({ publicId: body.public_id });
        return;
      }
      const message =
        typeof body.error?.message === 'string' ? body.error.message : 'The upload failed';
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error('Could not reach the image service'));
    xhr.onabort = () => reject(new UploadAbortedError('Upload cancelled'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}

/**
 * Adds Cloudinary delivery transforms (auto format and quality, width) to a Cloudinary URL.
 * Any other URL is returned unchanged.
 */
export function cloudinaryImageUrl(url: string, width: number): string {
  if (!url.startsWith('https://res.cloudinary.com/')) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width}/`);
}
