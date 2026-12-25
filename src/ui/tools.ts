import {
  Combine,
  Droplets,
  Grid3x3,
  PenLine,
  Scissors,
  type LucideIcon,
} from 'lucide-react';
import type { ToolId } from '../core/fileName';

export const TOOLS: { id: ToolId; name: string; Icon: LucideIcon }[] = [
  { id: 'sign', name: '簽名', Icon: PenLine },
  { id: 'watermark', name: '浮水印', Icon: Droplets },
  { id: 'merge', name: '合併', Icon: Combine },
  { id: 'split', name: '分割', Icon: Scissors },
  { id: 'redact', name: '馬賽克', Icon: Grid3x3 },
];

export const toolName = (id: ToolId) =>
  TOOLS.find((tool) => tool.id === id)!.name;
