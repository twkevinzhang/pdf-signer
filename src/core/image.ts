export interface PngImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export interface TextStyle {
  family: string;
  sizePt: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color: string;
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas is unavailable.');
  return { canvas, context };
}

export async function canvasToPng(canvas: HTMLCanvasElement): Promise<PngImage> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('The image is too large.');
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
  };
}

/** Crops to the drawn pixels. Returns null when nothing was drawn. */
export function trimCanvas(source: HTMLCanvasElement): HTMLCanvasElement | null {
  const context = source.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  const { width, height } = source;
  const { data } = context.getImageData(0, 0, width, height);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const x = ((i - 3) / 4) % width;
    const y = Math.floor((i - 3) / 4 / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  const target = createCanvas(right - left + 1, bottom - top + 1);
  target.context.drawImage(source, -left, -top);
  return target.canvas;
}

export async function normalizeImage(
  file: Blob,
  maxSide = 2000
): Promise<PngImage> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const { canvas, context } = createCanvas(
    bitmap.width * scale,
    bitmap.height * scale
  );
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvasToPng(canvas);
}

export async function textToPng(
  text: string,
  style: TextStyle,
  dpi = 300
): Promise<PngImage> {
  const size = (style.sizePt * dpi) / 72;
  const font = `${style.italic ? 'italic ' : ''}${
    style.bold ? 'bold ' : ''
  }${size}px ${style.family}`;
  // A web font that is still loading would silently fall back.
  await document.fonts.load(font, text);

  const probe = createCanvas(1, 1).context;
  probe.font = font;
  const metrics = probe.measureText(text);
  // Script and italic letters lean outside their advance width.
  const padding = Math.ceil(size * 0.3);
  const ascent = Math.max(metrics.actualBoundingBoxAscent, size * 0.8);
  const descent = Math.max(metrics.actualBoundingBoxDescent, size * 0.25);
  const { canvas, context } = createCanvas(
    metrics.width + padding * 2,
    ascent + descent + padding * 2
  );
  context.font = font;
  context.fillStyle = style.color;
  context.fillText(text, padding, padding + ascent);
  if (style.underline)
    context.fillRect(
      padding,
      padding + ascent + size * 0.12,
      metrics.width,
      Math.max(1, size * 0.06)
    );
  return canvasToPng(trimCanvas(canvas) ?? canvas);
}

const urls = new WeakMap<PngImage, string>();

/** An address for showing the image. Lives as long as the tab. */
export function imageUrl(image: PngImage): string {
  let url = urls.get(image);
  if (!url) {
    url = URL.createObjectURL(
      new Blob([image.bytes as BlobPart], { type: 'image/png' })
    );
    urls.set(image, url);
  }
  return url;
}
