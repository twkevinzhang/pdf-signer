import { PDFArray, PDFDict, PDFName, type PDFDocument } from 'pdf-lib';

const name = (key: string) => PDFName.of(key);
/** Entries that lead to other pages or to parts of the whole document. */
const OUTWARD = ['B', 'StructParents', 'AA'].map(name);

/**
 * Cuts the ties between pages, such as links that jump to another page.
 * `copyPages` would follow them and hide those pages in the new file.
 */
export function detachPages(doc: PDFDocument): void {
  for (const page of doc.getPages()) {
    OUTWARD.forEach((key) => page.node.delete(key));
    const annots = page.node.Annots();
    if (!annots) continue;
    const kept = doc.context.obj([]) as PDFArray;
    for (const item of annots.asArray()) {
      const annotation = doc.context.lookup(item);
      if (!(annotation instanceof PDFDict)) continue;
      const action = annotation.lookup(name('A'));
      const isJump =
        annotation.has(name('Dest')) ||
        (action instanceof PDFDict && action.get(name('S')) === name('GoTo'));
      if (isJump) continue;
      ['P', 'AA', 'StructParent'].forEach((key) =>
        annotation.delete(name(key))
      );
      if (action instanceof PDFDict) action.delete(name('Next'));
      kept.push(item);
    }
    page.node.set(name('Annots'), kept);
  }
}
