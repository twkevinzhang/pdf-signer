import {
  decodePDFRawStream,
  PDFDict,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';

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

export const toBytes = (text: string) =>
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

/** What else to remove from each piece that is copied. */
export interface Cleaner {
  content(content: string): string;
  object(value: PDFObject): PDFObject;
}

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
export function pruneResources(
  resources: PDFDict,
  content: string,
  context: PDFContext,
  done: Map<PDFRef, PDFRef>,
  clean: Cleaner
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
          ? cleanObject(value, content, resources, context, done, clean)
          : clean.object(value)
      );
    }
    copy.set(name(kind), kept);
  }
  return copy;
}

/** Cleans a form or pattern that has content and resources of its own. */
function cleanObject(
  ref: PDFRef,
  parentContent: string,
  parentResources: PDFDict,
  context: PDFContext,
  done: Map<PDFRef, PDFRef>,
  clean: Cleaner
): PDFRef {
  const known = done.get(ref);
  if (known) return known;
  const object = context.lookup(ref);
  if (!(object instanceof PDFStream)) {
    if (object) clean.object(object);
    return ref;
  }
  clean.object(object.dict);
  const isForm = object.dict.get(name('Subtype')) === name('Form');
  if (!isForm && !object.dict.has(name('PatternType'))) return ref;

  const target = context.nextRef();
  done.set(ref, target);
  const content = clean.content(streamText(object));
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
      done,
      clean
    )
  );
  const stream = context.flateStream(toBytes(content));
  for (const [key, value] of dict.entries()) stream.dict.set(key, value);
  context.assign(target, stream);
  return target;
}
