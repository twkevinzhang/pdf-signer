export type DateStyle = 'iso' | 'roc';

export function formatDate(date: Date, style: DateStyle): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (style === 'roc') return `民國${year - 1911}年${month}月${day}日`;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${year}/${pad(month)}/${pad(day)}`;
}
