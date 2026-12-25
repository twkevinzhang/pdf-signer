import { normalizeText } from './normalizeText';

export type ToolId = 'sign' | 'watermark' | 'merge' | 'split' | 'redact';

const SUFFIX: Record<ToolId, string> = {
  sign: '已簽名',
  watermark: '浮水印',
  merge: '已合併',
  split: '分割',
  redact: '馬賽克',
};

export const baseName = (name: string): string => name.replace(/\.pdf$/i, '');

export function outputName(
  source: string,
  tool: ToolId,
  detail?: string
): string {
  return `${baseName(source)}-${detail ?? SUFFIX[tool]}.pdf`;
}

const HAN = /\p{Script=Han}/u;

/** Whether the two share a run of characters long enough to mean something. */
function sharesText(name: string, removed: string): boolean {
  const words = removed.split(/[^\p{L}\p{N}]+/u);
  return words.some((word) => {
    if (word.length > 1 && name.includes(word)) return true;
    for (let i = 0; i < word.length; i += 1) {
      const size = HAN.test(word.slice(i, i + 2)) ? 2 : 5;
      const run = word.slice(i, i + size);
      if (run.length === size && name.includes(run)) return true;
    }
    return false;
  });
}

/** Names a redacted file without repeating what was erased from it. */
export function redactedName(source: string, removedTexts: string[]): string {
  const name = normalizeText(baseName(source));
  return removedTexts.some((text) => sharesText(name, normalizeText(text)))
    ? '已馬賽克.pdf'
    : outputName(source, 'redact');
}
