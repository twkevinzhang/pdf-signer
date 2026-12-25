import {
  PDFDict,
  PDFName,
  type PDFObject,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import {
  pageContents,
  pruneResources,
  toBytes,
  type Cleaner,
} from '../../core/pageContent';

const KEEP = new Set(
  [
    'Type',
    'Parent',
    'MediaBox',
    'CropBox',
    'Rotate',
    'UserUnit',
    'Resources',
    'Contents',
    'Group',
  ].map((key) => PDFName.of(key))
);
/** Descriptions and private data that can repeat what was erased. */
const PRIVATE = [
  'Metadata',
  'PieceInfo',
  'OPI',
  'Alternates',
  'StructParent',
  'StructParents',
  'ActualText',
  'Alt',
  'E',
].map((key) => PDFName.of(key));
const name = (key: string) => PDFName.of(key);

const TEXT_ENTRY =
  /\/(?:ActualText|Alt|E)\s*(?:<[0-9A-Fa-f\s]*>|\((?:[^\\()]|\\[\s\S]|\((?:[^\\()]|\\[\s\S])*\))*\))/g;

/** Drops replacement texts such as /ActualText, which outlive the glyphs. */
const withoutReplacementText = (content: string) =>
  content.replace(TEXT_ENTRY, ' ');

const CLEANER: Cleaner = {
  content: withoutReplacementText,
  object: (value: PDFObject) => {
    if (value instanceof PDFDict) PRIVATE.forEach((key) => value.delete(key));
    return value;
  },
};

/** Reduces a page to what is drawn on it, ready for `copyPages`. */
export function stripPage(page: PDFPage, done: Map<PDFRef, PDFRef>): void {
  const { context } = page.doc;
  const content = withoutReplacementText(pageContents(page));
  const resources = page.node.Resources();
  if (resources)
    page.node.set(
      name('Resources'),
      pruneResources(resources, content, context, done, CLEANER)
    );
  page.node.set(
    name('Contents'),
    context.register(context.flateStream(toBytes(content)))
  );
  for (const key of page.node.keys()) if (!KEEP.has(key)) page.node.delete(key);
}
