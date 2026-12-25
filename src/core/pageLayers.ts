import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFStream,
  type PDFDocument,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';

const name = (key: string) => PDFName.of(key);

/** Whether a page shows or hides parts through optional layers. */
export function usesLayers(page: PDFPage): boolean {
  const { context } = page.doc;
  const seen = new Set<PDFObject>();
  const visit = (value: PDFObject | undefined): boolean => {
    const object = value && context.lookup(value);
    if (!object || seen.has(object)) return false;
    seen.add(object);
    if (object instanceof PDFArray) return object.asArray().some(visit);
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) return false;
    const type = dict.get(name('Type'));
    if (type === name('OCG') || type === name('OCMD') || dict.has(name('OC')))
      return true;
    return dict
      .entries()
      .some(([key, item]) => key !== name('Parent') && visit(item));
  };
  return visit(page.node.Resources());
}

/** Whether the document opens with some of its layers switched off. */
export function hidesLayers(doc: PDFDocument): boolean {
  const layers = doc.catalog.lookup(name('OCProperties'));
  const config = layers instanceof PDFDict && layers.lookup(name('D'));
  if (!(config instanceof PDFDict)) return false;
  const off = config.lookup(name('OFF'));
  return (
    config.get(name('BaseState')) === name('OFF') ||
    (off instanceof PDFArray && off.size() > 0)
  );
}
