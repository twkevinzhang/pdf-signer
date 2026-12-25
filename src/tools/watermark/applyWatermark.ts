import { PDFDocument, PDFName, type PDFArray } from 'pdf-lib';
import { drawImageUpright } from '../../core/drawImageUpright';
import { visibleGeometry } from '../../core/pageGeometry';
import { placements, type WatermarkOptions } from './layout';

export async function applyWatermark(
  bytes: Uint8Array,
  options: WatermarkOptions
): Promise<Uint8Array> {
  const { image, angle, opacity, layer, from, to } = options;
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const picture = await doc.embedPng(image.bytes);
  for (const page of doc.getPages().slice(from - 1, to)) {
    const { width, height, rotation } = visibleGeometry(page);
    const view =
      rotation % 180 ? { width: height, height: width } : { width, height };
    for (const rect of placements(view, options))
      drawImageUpright(page, picture, rect, { angle, opacity });
    if (layer === 'over') continue;
    // The marks were drawn into the last stream. Drawing it first puts them
    // behind everything else.
    const streams = (page.node.Contents() as PDFArray).asArray();
    page.node.set(
      PDFName.of('Contents'),
      doc.context.obj([streams[streams.length - 1], ...streams.slice(0, -1)])
    );
  }
  return doc.save({ updateFieldAppearances: false });
}
