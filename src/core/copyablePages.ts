import {
  PDFArray,
  PDFDict,
  PDFName,
  type PDFDocument,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import { pageContents, pruneResources, type Cleaner } from './pageContent';

const name = (key: string) => PDFName.of(key);
/** Entries that lead to other pages or to parts of the whole document. */
const OUTWARD = ['B', 'StructParents', 'AA'].map(name);

const KEEP_ALL: Cleaner = {
  content: (content) => content,
  object: (value) => value,
};

/** Whether a font draws with the resources of the page it is used on. */
const borrowsResources = (page: PDFPage) => {
  const fonts = page.node.Resources()?.lookup(name('Font'));
  return (
    fonts instanceof PDFDict &&
    fonts.keys().some((key) => {
      const font = fonts.lookup(key);
      return (
        font instanceof PDFDict &&
        font.get(name('Subtype')) === name('Type3') &&
        !font.has(name('Resources'))
      );
    })
  );
};

/** Drops pictures and the like that are listed for a page but not on it. */
function dropUnused(page: PDFPage, done: Map<PDFRef, PDFRef>): void {
  const resources = page.node.Resources();
  if (!resources || borrowsResources(page)) return;
  try {
    page.node.set(
      name('Resources'),
      pruneResources(
        resources,
        pageContents(page),
        page.doc.context,
        done,
        KEEP_ALL
      )
    );
  } catch {
    // Content that cannot be read is copied with everything it lists.
  }
}

/**
 * Cuts the ties between pages, such as links that jump to another page.
 * `copyPages` would follow them and hide those pages in the new file. Pages
 * also often share one list of pictures, which would all come along.
 */
export function detachPages(doc: PDFDocument): void {
  const done = new Map<PDFRef, PDFRef>();
  for (const page of doc.getPages()) {
    dropUnused(page, done);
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
