import type { Pixels } from './gates';

/**
 * Decode an image file (the stored JPEG crop) to pixels. Signs are always read from the stored JPEG, at capture
 * and later, so a check read today and re-read after a rules change sees the same pixels.
 */
export async function blobPixels(blob: Blob): Promise<Pixels> {
  let src: CanvasImageSource & { width: number; height: number };
  let done = () => {};
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(blob);
    src = bmp;
    done = () => bmp.close();
  } else {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    await img.decode();
    src = img;
    done = () => URL.revokeObjectURL(url);
  }
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  done();
  return ctx.getImageData(0, 0, c.width, c.height);
}
