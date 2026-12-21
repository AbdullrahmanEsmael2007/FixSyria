import type { TKey } from '@/lib/i18n';

export const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTO_EDGE = 1280;
export const PHOTO_QUALITY = 0.78;

export class UploadError extends Error {
  constructor(public key: TKey | null, msg: string, public unauthorized = false) {
    super(msg);
  }
}

export function validatePhoto(file: File): void {
  if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(file.type)) {
    throw new UploadError('badType', 'Only JPEG, PNG or WebP images are allowed.');
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new UploadError('tooBig', 'That image is larger than 10 MB.');
  }
}

export function encodePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new UploadError(null, 'This browser cannot process the image.'));
        return;
      }
      ctx.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', PHOTO_QUALITY));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new UploadError('badType', 'The file could not be read as an image.'));
    };
    image.src = url;
  });
}
