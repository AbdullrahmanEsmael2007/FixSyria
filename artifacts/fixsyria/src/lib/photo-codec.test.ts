import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_BYTES, UploadError, validatePhoto } from './photo-codec';

function makeFile(size: number, type: string): File {
  return new File([new Uint8Array(size)], 'photo', { type });
}

async function keyOf(fn: () => void): Promise<string | undefined> {
  try {
    fn();
    return undefined;
  } catch (error) {
    expect(error).toBeInstanceOf(UploadError);
    return (error as UploadError).key ?? null;
  }
}

describe('validatePhoto', () => {
  it('rejects a non-image type', async () => {
    expect(await keyOf(() => validatePhoto(makeFile(1024, 'text/plain')))).toBe('badType');
  });

  it('rejects a jpeg above 10 MB', async () => {
    const big = makeFile(MAX_PHOTO_BYTES + 1024 * 1024, 'image/jpeg');
    expect(await keyOf(() => validatePhoto(big))).toBe('tooBig');
  });

  it('accepts a small png', () => {
    expect(() => validatePhoto(makeFile(1024, 'image/png'))).not.toThrow();
  });

  it('accepts a webp at exactly the limit', () => {
    expect(() => validatePhoto(makeFile(MAX_PHOTO_BYTES, 'image/webp'))).not.toThrow();
  });
});
