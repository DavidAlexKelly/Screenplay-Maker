import type { StorageError } from '../storage/backend';

const MAX_SIDE = 1800;
/** Shrinks big pictures before they are stored. This also drops hidden data such as where a photo was taken. */
export const prepareImage = async (f: File): Promise<Blob> => {
  if (f.type === 'image/gif') return f;
  const url = URL.createObjectURL(f),
    im = new Image();
  try {
    im.src = url;
    await im.decode();
  } catch {
    throw { message: `${f.name || 'That file'} isn’t an image this browser can open. Try a JPEG or PNG.` };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  const k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight)),
    c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * k));
  c.height = Math.max(1, Math.round(im.naturalHeight * k));
  const x = c.getContext('2d'),
    png = f.type === 'image/png' && f.size < 1.5e6;
  if (!x) throw { message: 'That image could not be prepared.' };
  if (!png) {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
  }
  x.drawImage(im, 0, 0, c.width, c.height);
  return new Promise((ok, no) =>
    c.toBlob(
      (b) => (b ? ok(b) : no({ message: 'That image could not be prepared.' })),
      png ? 'image/png' : 'image/jpeg',
      0.88,
    ),
  );
};
export const imageProblem = (e: unknown) => {
  const { code = '', message } = (e ?? {}) as StorageError;
  return (
    (
      {
        quota_or_state: 'Image storage is full. Clear unused images on the Full script page.',
        quota_exceeded: 'This browser is out of space for images.',
        too_large: 'That image is too large.',
        rate_limited: 'Too many uploads at once. Wait a moment and try again.',
        upstream_auth: 'Reload the page and sign in again to upload.',
      } as Record<string, string>
    )[code] ??
    message ??
    'The upload didn’t work. Try again.'
  );
};
