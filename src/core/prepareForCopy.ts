import { PDFDocument } from 'pdf-lib';
import { detachPages } from './copyablePages';
import { hidesLayers, usesLayers } from './pageLayers';
import { openPdfjs } from './pdfjs';
import type { PdfFile } from './session';

/**
 * Makes a file whose pages can be copied one by one without looking
 * different: form values become page content, and pages that cannot be kept as
 * they are become pictures. Null when the user declines that.
 */
export async function prepareForCopy(
  { bytes, info }: PdfFile,
  confirmRaster: (pages: number[]) => Promise<boolean>
): Promise<Uint8Array | null> {
  const loaded = await PDFDocument.load(bytes, { updateMetadata: false });
  // Which layers are off is stored outside the pages and would get lost.
  const layered = hidesLayers(loaded)
    ? loaded.getPages().flatMap((page, i) => (usesLayers(page) ? [i + 1] : []))
    : [];
  if (!info.hasForm && !layered.length) return bytes;

  // Loads the PDF engine, which most files never need.
  const { flattenChecked, rasterizePage } = await import('../engine/flatten');
  const flat = info.hasForm
    ? await flattenChecked(bytes)
    : { bytes, badPages: [] };
  const raster = [...new Set([...layered, ...flat.badPages])].sort(
    (a, b) => a - b
  );
  if (!raster.length) return flat.bytes;
  if (!(await confirmRaster(raster))) return null;

  const original = await openPdfjs(bytes);
  try {
    const source = await PDFDocument.load(flat.bytes, {
      updateMetadata: false,
    });
    detachPages(source);
    const target = await PDFDocument.create();
    const kept = source.getPageIndices().filter((i) => !raster.includes(i + 1));
    const copies = await target.copyPages(source, kept);
    for (const index of source.getPageIndices()) {
      if (raster.includes(index + 1))
        await rasterizePage(original, index + 1, target);
      else target.addPage(copies[kept.indexOf(index)]);
    }
    return await target.save();
  } finally {
    void original.loadingTask.destroy();
  }
}

export const pageNames = (pages: number[]): string =>
  `第 ${pages.join('、')} 頁`;
