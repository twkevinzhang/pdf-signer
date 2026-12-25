/**
 * Radicals that PDF text often holds in place of the ordinary character and
 * that Unicode normalization leaves alone.
 */
const RADICALS = new Map(
  Object.entries({
    '⺠': '民',
    '⻑': '長',
    '⻄': '西',
    '⻘': '青',
    '⻝': '食',
    '⻞': '食',
    '⻁': '虎',
    '⻤': '鬼',
    '⻣': '骨',
    '⺼': '肉',
    '⺟': '母',
    '⺝': '月',
    '⺜': '日',
    '⺩': '王',
    '⺬': '示',
    '⺧': '牛',
    '⺶': '羊',
    '⺽': '臼',
    '⺎': '兀',
    '⺒': '巳',
    '⺓': '幺',
    '⺐': '尢',
    '⺌': '小',
    '⻗': '雨',
    '⺫': '目',
    '⻩': '黄',
    '⻫': '斉',
    '⻭': '歯',
    '⻯': '竜',
    '⻅': '见',
    '⻆': '角',
    '⻋': '车',
    '⻓': '长',
    '⻔': '门',
    '⻙': '韦',
    '⻚': '页',
    '⻛': '风',
    '⻜': '飞',
    '⻢': '马',
    '⻥': '鱼',
    '⻦': '鸟',
    '⻨': '麦',
    '⻬': '齐',
    '⻮': '齿',
    '⻰': '龙',
    '⻳': '龟',
  })
);

/** The form in which texts are compared. */
export function normalizeText(text: string): string {
  return [...text]
    .map((char) => RADICALS.get(char) ?? char)
    .join('')
    .normalize('NFKC')
    .toLowerCase();
}
