import { PDFDict, PDFName, PDFStream, type PDFPage } from 'pdf-lib';
import { pageContents, streamText } from '../../core/pageContent';
import { tokenize } from './contentUsage';

const PAINT = new Set('f F f* B B* b b* S s n'.split(' '));

/** Whether a path is nothing more than one upright rectangle. */
function isRectangle(path: { word: string; args: number[] }[]): boolean {
  if (path.length === 1 && path[0].word === 're') return true;
  const points = path.filter(({ word }) => word !== 'h');
  if (points.length < 4 || points.length > 5) return false;
  if (points.some(({ word }, i) => word !== (i ? 'l' : 'm'))) return false;
  const [first] = points;
  const corners = points.map(({ args }) => args);
  if (corners.length === 5 && String(corners.pop()) !== String(first.args))
    return false;
  return corners.every(([x, y], i) => {
    const [nextX, nextY] = corners[(i + 1) % 4];
    const [lastX, lastY] = corners[(i + 3) % 4];
    return (x === nextX && y === lastY) || (y === nextY && x === lastX);
  });
}

/**
 * Whether anything on the page gets its shape from something other than the
 * paint itself: a soft mask, a clip that is not a rectangle, or a repeated
 * tile. Erasing removes paint only, so the shape would stay in the file while
 * the page looks clean.
 */
export function usesShapedPaint(page: PDFPage): boolean {
  const visited = new Set<PDFStream>();

  const read = (content: string, resources: PDFDict | undefined): boolean => {
    const find = (kind: string, key: string) => {
      const entries = resources?.lookup(PDFName.of(kind));
      return entries instanceof PDFDict
        ? entries.lookup(PDFName.of(key))
        : undefined;
    };
    let name = '';
    let args: number[] = [];
    let path: { word: string; args: number[] }[] = [];
    let clips = false;
    for (const token of tokenize(content)) {
      if (token.type === 'name') name = token.value;
      if (token.type !== 'word') continue;
      const word = token.value;
      if (/^[-+.\d]/.test(word)) {
        args.push(Number(word));
        continue;
      }
      if (['m', 'l', 'c', 'v', 'y', 'h', 're'].includes(word))
        path.push({ word, args });
      else if (word === 'W' || word === 'W*') clips = true;
      else if (PAINT.has(word)) {
        if (clips && path.length && !isRectangle(path)) return true;
        path = [];
        clips = false;
      } else if (word === 'Tr') {
        // Modes 4 to 7 add the letters to the clip.
        if (args[args.length - 1] >= 4) return true;
      } else if (word === 'gs') {
        const state = find('ExtGState', name);
        if (
          state instanceof PDFDict &&
          state.lookup(PDFName.of('SMask')) instanceof PDFDict
        )
          return true;
      } else if (/^(?:scn|SCN)$/.test(word) && name) {
        // Tiles are streams. Gradients are not and hold no shapes.
        if (find('Pattern', name) instanceof PDFStream) return true;
      } else if (word === 'Do') {
        const form = find('XObject', name);
        if (
          form instanceof PDFStream &&
          form.dict.get(PDFName.of('Subtype')) === PDFName.of('Form') &&
          !visited.has(form)
        ) {
          visited.add(form);
          const own = form.dict.lookup(PDFName.of('Resources'));
          if (read(streamText(form), own instanceof PDFDict ? own : resources))
            return true;
        }
      }
      name = '';
      args = [];
    }
    return false;
  };

  try {
    return read(pageContents(page), page.node.Resources());
  } catch {
    return true; // what cannot be read cannot be ruled out
  }
}
