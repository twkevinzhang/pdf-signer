import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';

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

export function streamText(stream: PDFStream): string {
  const data =
    stream instanceof PDFRawStream
      ? decodePDFRawStream(stream).decode()
      : stream.getContents();
  let text = '';
  for (let i = 0; i < data.length; i += 8192)
    text += String.fromCharCode(...data.subarray(i, i + 8192));
  return text;
}

const toBytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

export function pageContents(page: PDFPage): string {
  const contents = page.node.Contents();
  if (!contents) return '';
  if (contents instanceof PDFStream) return streamText(contents);
  return contents
    .asArray()
    .map((item) => page.doc.context.lookup(item))
    .filter((item): item is PDFStream => item instanceof PDFStream)
    .map(streamText)
    .join('\n');
}

const TEXT_ENTRY =
  /\/(?:ActualText|Alt|E)\s*(?:<[0-9A-Fa-f\s]*>|\((?:[^\\()]|\\[\s\S]|\((?:[^\\()]|\\[\s\S])*\))*\))/g;

/** Drops replacement texts such as /ActualText, which outlive the glyphs. */
const withoutReplacementText = (content: string) =>
  content.replace(TEXT_ENTRY, ' ');

const usedNames = (content: string) =>
  new Set(
    [...content.matchAll(/\/([^\s/<>[\](){}%]+)/g)].map(([, raw]) =>
      PDFName.of(raw)
    )
  );

/**
 * Copies a resource dictionary with only the entries the content uses. Pages
 * often share one dictionary, which would keep erased pictures in the file.
 */
function pruneResources(
  resources: PDFDict,
  content: string,
  context: PDFContext,
  done: Map<PDFRef, PDFRef>
): PDFDict {
  const used = usedNames(content);
  const copy = context.obj({}) as PDFDict;
  for (const [key, value] of resources.entries()) copy.set(key, value);
  for (const kind of [
    'XObject',
    'Pattern',
    'Shading',
    'Properties',
    'Font',
    'ExtGState',
  ]) {
    const entries = context.lookup(resources.get(name(kind)));
    if (!(entries instanceof PDFDict)) continue;
    const kept = context.obj({}) as PDFDict;
    for (const [key, value] of entries.entries()) {
      if (!used.has(key)) continue;
      kept.set(
        key,
        value instanceof PDFRef
          ? cleanObject(value, content, resources, context, done)
          : cleanDict(value)
      );
    }
    copy.set(name(kind), kept);
  }
  return copy;
}

function cleanDict(value: PDFObject): PDFObject {
  if (value instanceof PDFDict) PRIVATE.forEach((key) => value.delete(key));
  return value;
}

/** Cleans a form or pattern that has content and resources of its own. */
function cleanObject(
  ref: PDFRef,
  parentContent: string,
  parentResources: PDFDict,
  context: PDFContext,
  done: Map<PDFRef, PDFRef>
): PDFRef {
  const known = done.get(ref);
  if (known) return known;
  const object = context.lookup(ref);
  if (!(object instanceof PDFStream)) {
    if (object) cleanDict(object);
    return ref;
  }
  cleanDict(object.dict);
  const isForm = object.dict.get(name('Subtype')) === name('Form');
  if (!isForm && !object.dict.has(name('PatternType'))) return ref;

  const target = context.nextRef();
  done.set(ref, target);
  const content = withoutReplacementText(streamText(object));
  const dict = context.obj({}) as PDFDict;
  for (const [key, value] of object.dict.entries())
    if (!['Filter', 'DecodeParms', 'Length', 'DL'].some((k) => key === name(k)))
      dict.set(key, value);
  const own = context.lookup(object.dict.get(name('Resources')));
  dict.set(
    name('Resources'),
    pruneResources(
      own instanceof PDFDict ? own : parentResources,
      own instanceof PDFDict ? content : `${content}\n${parentContent}`,
      context,
      done
    )
  );
  const stream = context.flateStream(toBytes(content));
  for (const [key, value] of dict.entries()) stream.dict.set(key, value);
  context.assign(target, stream);
  return target;
}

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

/**
 * Whether the page paints through a mask holding text or pictures. Erasing
 * works on the page's content, so such a mask would survive it.
 */
export function usesContentMask(page: PDFPage): boolean {
  const { context } = page.doc;
  const states = context.lookup(page.node.Resources()?.get(name('ExtGState')));
  if (!(states instanceof PDFDict)) return false;
  return states.values().some((value) => {
    const state = context.lookup(value);
    const mask =
      state instanceof PDFDict && context.lookup(state.get(name('SMask')));
    const group =
      mask instanceof PDFDict && context.lookup(mask.get(name('G')));
    return (
      group instanceof PDFStream &&
      /\b(?:Tj|TJ|Do)\b|['"]\s/.test(streamText(group))
    );
  });
}

/** Reduces a page to what is drawn on it, ready for `copyPages`. */
export function stripPage(page: PDFPage, done: Map<PDFRef, PDFRef>): void {
  const { context } = page.doc;
  const content = withoutReplacementText(pageContents(page));
  const resources = page.node.Resources();
  if (resources)
    page.node.set(
      name('Resources'),
      pruneResources(resources, content, context, done)
    );
  page.node.set(
    name('Contents'),
    context.register(context.flateStream(toBytes(content)))
  );
  for (const key of page.node.keys()) if (!KEEP.has(key)) page.node.delete(key);
}
