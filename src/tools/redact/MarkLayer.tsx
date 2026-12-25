import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import styled from 'styled-components';
import type { NormalizedPdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';
import { Theme } from '../../styles/DesignSystem';
import type { ViewSize } from '../../ui/PageView';
import { BLOCK_PT, strokeToRects } from './brush';
import { paintMosaic } from './mosaic';
import type { Mark } from './redactPdf';

export type MarkMode = 'brush' | 'box' | 'select';

const Layer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  touch-action: none;
  cursor: crosshair;
  user-select: none;
  -webkit-user-select: none;

  &[data-mode='select'] {
    touch-action: auto;
    cursor: default;
  }
`;

const Item = styled.div`
  position: absolute;
  pointer-events: none;
  outline-offset: 1px;

  &[aria-selected='true'] {
    outline: 2px solid ${Theme.colors.primary};
  }
`;

const Block = styled.div`
  position: absolute;
  image-rendering: pixelated;

  &[data-active='true'] {
    pointer-events: auto;
    cursor: pointer;
  }

  &[data-movable='true'] {
    touch-action: none;
    cursor: move;
  }
`;

const Handle = styled.span`
  position: absolute;
  right: -11px;
  bottom: -11px;
  width: 22px;
  height: 22px;
  box-sizing: border-box;
  border: 3px solid white;
  border-radius: 50%;
  background: ${Theme.colors.primary};
  box-shadow: ${Theme.shadows.soft};
  pointer-events: auto;
  cursor: nwse-resize;
  touch-action: none;
`;

const TILE_BLOCKS = 32;
let tile: string | null = null;

/** A random mosaic, repeated behind every mark. */
function mosaicTile(): string {
  if (tile) return tile;
  const canvas = document.createElement('canvas');
  canvas.width = TILE_BLOCKS;
  canvas.height = TILE_BLOCKS;
  const area = { x: 0, y: 0, width: TILE_BLOCKS, height: TILE_BLOCKS };
  paintMosaic(canvas.getContext('2d')!, area, 1);
  tile = `url(${canvas.toDataURL()})`;
  return tile;
}

type Rect = NormalizedPdfRectangle;
type Point = { x: number; y: number };
type Change = (rect: Rect, dx: number, dy: number) => Rect;

const clamp = (value: number, max = 1) => Math.min(Math.max(0, value), max);

const moveBy: Change = (rect, dx, dy) => ({
  ...rect,
  x: clamp(rect.x + dx, 1 - rect.width),
  y: clamp(rect.y + dy, 1 - rect.height),
});

const resizeBy: Change = (rect, dx, dy) => ({
  ...rect,
  width: Math.min(Math.max(0.01, rect.width + dx), 1 - rect.x),
  height: Math.min(Math.max(0.01, rect.height + dy), 1 - rect.y),
});

function between(a: Point, b: Point): Rect {
  const [x1, x2] = [clamp(Math.min(a.x, b.x)), clamp(Math.max(a.x, b.x))];
  const [y1, y2] = [clamp(Math.min(a.y, b.y)), clamp(Math.max(a.y, b.y))];
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

function boundsOf(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  };
}

/** Smaller boxes are slips of the hand. In screen pixels. */
const MIN_BOX = 5;

type Gesture =
  | { type: 'draw'; pointer: number; points: Point[] }
  | { type: 'change'; pointer: number; mark: Mark; from: Point; change: Change }
  | { type: 'pan' };

export function MarkLayer({
  page,
  marks,
  size,
  mode,
  brush,
  selected,
  onSelect,
  onAdd,
  onChange,
  onRemove,
}: {
  page: number;
  marks: Mark[];
  size: ViewSize;
  mode: MarkMode;
  /** Brush width in points. */
  brush: number;
  selected: string | null;
  onSelect(id: string | null): void;
  onAdd(mark: Mark): void;
  onChange(id: string, rect: Rect): void;
  onRemove(id: string): void;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const [draft, setDraft] = useState<Mark | null>(null);

  const locate = (event: PointerEvent): Point => {
    const box = layer.current!.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    };
  };

  const drawn = (points: Point[]): Mark => ({
    id: 'draft',
    page,
    kind: mode === 'brush' ? 'brush' : 'box',
    rects:
      mode === 'brush'
        ? strokeToRects(points, brush, {
            width: size.widthPt,
            height: size.heightPt,
          })
        : [between(points[0], points[points.length - 1])],
  });

  const down = (event: PointerEvent) => {
    if (event.pointerType === 'touch' && mode !== 'select') {
      fingers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
      if (fingers.current.size > 1) {
        // A second finger means scrolling, so forget what the first one drew.
        gesture.current = { type: 'pan' };
        setDraft(null);
        layer.current!.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (gesture.current || event.button) return;
    const target = event.target as HTMLElement;
    const id = target.closest<HTMLElement>('[data-mark]')?.dataset.mark;
    const mark = marks.find((item) => item.id === id);
    if (mark && mode !== 'brush') {
      onSelect(mark.id);
      // Lets the delete and arrow keys reach it.
      target
        .closest<HTMLElement>('[data-mark]')!
        .focus({ preventScroll: true });
      event.preventDefault();
      if (mark.kind !== 'box') return;
      gesture.current = {
        type: 'change',
        pointer: event.pointerId,
        mark,
        from: locate(event),
        change: target.dataset.testid === 'resize' ? resizeBy : moveBy,
      };
    } else {
      onSelect(null);
      if (mode === 'select') return;
      const points = [locate(event)];
      gesture.current = { type: 'draw', pointer: event.pointerId, points };
      if (mode === 'brush') setDraft(drawn(points));
    }
    layer.current!.setPointerCapture(event.pointerId);
  };

  const move = (event: PointerEvent) => {
    const now = gesture.current;
    if (!now) return;
    if (now.type === 'pan') {
      const last = fingers.current.get(event.pointerId);
      if (!last) return;
      const count = fingers.current.size;
      layer
        .current!.closest('main')
        ?.scrollBy(
          (last.x - event.clientX) / count,
          (last.y - event.clientY) / count
        );
      fingers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });
      return;
    }
    if (now.pointer !== event.pointerId) return;
    const point = locate(event);
    if (now.type === 'draw') {
      now.points.push(point);
      setDraft(drawn(now.points));
      return;
    }
    const rect = now.change(
      now.mark.rects[0],
      point.x - now.from.x,
      point.y - now.from.y
    );
    setDraft({ ...now.mark, rects: [rect] });
  };

  const up = (event: PointerEvent) => {
    fingers.current.delete(event.pointerId);
    const now = gesture.current;
    if (now?.type === 'pan') {
      if (!fingers.current.size) gesture.current = null;
      return;
    }
    if (!now || now.pointer !== event.pointerId) return;
    gesture.current = null;
    setDraft(null);
    if (event.type === 'pointercancel') return;
    if (now.type === 'draw') {
      const mark = { ...drawn(now.points), id: crypto.randomUUID() };
      const [rect] = mark.rects;
      const tooSmall =
        !rect ||
        (mark.kind === 'box' &&
          (rect.width * size.width < MIN_BOX ||
            rect.height * size.height < MIN_BOX));
      if (!tooSmall) onAdd(mark);
    } else if (draft) {
      onChange(now.mark.id, draft.rects[0]);
    }
  };

  const onKeyDown = (event: KeyboardEvent, mark: Mark) => {
    if (event.key === 'Delete' || event.key === 'Backspace') onRemove(mark.id);
    else if (mark.kind === 'box') {
      const step = event.shiftKey ? 0.02 : 0.004;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const by = moves[event.key];
      if (!by) return;
      onChange(mark.id, moveBy(mark.rects[0], ...by));
    } else return;
    event.preventDefault();
  };

  const shown = marks.map((mark) => (draft?.id === mark.id ? draft : mark));
  if (draft?.id === 'draft') shown.push(draft);
  const tileSize = {
    width: (TILE_BLOCKS * BLOCK_PT * size.width) / size.widthPt,
    height: (TILE_BLOCKS * BLOCK_PT * size.height) / size.heightPt,
  };

  return (
    <Layer
      ref={layer}
      data-testid="mark-layer"
      data-mode={mode}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {shown.map((mark) => {
        if (!mark.rects.length) return null;
        const bounds = boundsOf(mark.rects);
        const isDraft = mark.id === 'draft';
        const isSelected = selected === mark.id;
        const active =
          !isDraft &&
          (mode === 'select' || (mode === 'box' && mark.kind === 'box'));
        return (
          <Item
            key={mark.id}
            data-testid={isDraft ? undefined : 'mark'}
            data-mark={mark.id}
            role="option"
            aria-label="馬賽克"
            aria-selected={isSelected}
            tabIndex={active ? 0 : -1}
            onKeyDown={(event) => onKeyDown(event, mark)}
            style={{
              left: `${bounds.x * 100}%`,
              top: `${bounds.y * 100}%`,
              width: `${bounds.width * 100}%`,
              height: `${bounds.height * 100}%`,
            }}
          >
            {mark.rects.map((rect, i) => (
              <Block
                key={i}
                data-block
                data-active={active}
                data-movable={active && mark.kind === 'box'}
                style={{
                  left: `${((rect.x - bounds.x) / bounds.width) * 100}%`,
                  top: `${((rect.y - bounds.y) / bounds.height) * 100}%`,
                  width: `${(rect.width / bounds.width) * 100}%`,
                  height: `${(rect.height / bounds.height) * 100}%`,
                  backgroundImage: mosaicTile(),
                  backgroundSize: `${tileSize.width}px ${tileSize.height}px`,
                  backgroundPosition: `${-rect.x * size.width}px ${
                    -rect.y * size.height
                  }px`,
                }}
              />
            ))}
            {isSelected && active && mark.kind === 'box' && (
              <Handle data-testid="resize" />
            )}
          </Item>
        );
      })}
    </Layer>
  );
}
