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
