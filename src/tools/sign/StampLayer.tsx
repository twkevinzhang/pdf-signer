import { useRef, useState, type PointerEvent } from 'react';
import styled from 'styled-components';
import { imageUrl } from '../../core/image';
import type { NormalizedPdfRectangle } from '../../domain/value-objects/PdfGeometryMapper';
import { Theme } from '../../styles/DesignSystem';
import type { ViewSize } from '../../ui/PageView';
import type { Stamp } from './applyStamps';

const Item = styled.div`
  position: absolute;
  cursor: move;
  touch-action: none;

  &[aria-selected='true'] {
    outline: 2px solid ${Theme.colors.primary};
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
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
  cursor: nwse-resize;
  touch-action: none;
`;

const clamp = (value: number, max: number) =>
  Math.min(Math.max(0, value), Math.max(0, max));

function moveBy(rect: NormalizedPdfRectangle, dx: number, dy: number) {
  return {
    ...rect,
    x: clamp(rect.x + dx, 1 - rect.width),
    y: clamp(rect.y + dy, 1 - rect.height),
  };
}

function scaleBy(rect: NormalizedPdfRectangle, dx: number, dy: number) {
  const wanted = Math.max(
    (rect.width + dx) / rect.width,
    (rect.height + dy) / rect.height
  );
  const largest = Math.min(
    (1 - rect.x) / rect.width,
    (1 - rect.y) / rect.height
  );
  const factor = Math.min(Math.max(wanted, 0.02 / rect.width), largest);
  return { ...rect, width: rect.width * factor, height: rect.height * factor };
}

export function StampLayer({
  stamps,
  size,
  selected,
  onSelect,
  onChange,
  onRemove,
}: {
  stamps: Stamp[];
  size: ViewSize;
  selected: string | null;
  onSelect(id: string | null): void;
  onChange(id: string, rect: NormalizedPdfRectangle): void;
  onRemove(id: string): void;
}) {
  const [draft, setDraft] = useState<{
    id: string;
    rect: NormalizedPdfRectangle;
  } | null>(null);
  const start = useRef<{
    x: number;
    y: number;
    rect: NormalizedPdfRectangle;
    change: typeof moveBy;
  } | null>(null);

  const begin = (event: PointerEvent, stamp: Stamp, change: typeof moveBy) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect(stamp.id);
    start.current = {
      x: event.clientX,
      y: event.clientY,
      rect: stamp.rect,
      change,
    };
  };
  const drag = (event: PointerEvent, id: string) => {
    if (!start.current) return;
    event.stopPropagation();
    const { x, y, rect, change } = start.current;
    setDraft({
      id,
      rect: change(
        rect,
        (event.clientX - x) / size.width,
        (event.clientY - y) / size.height
      ),
    });
  };
  const end = (event: PointerEvent) => {
    event.stopPropagation();
    if (start.current && draft) onChange(draft.id, draft.rect);
    start.current = null;
    setDraft(null);
  };

  return (
    <div
      style={{ position: 'absolute', inset: 0 }}
      onPointerDown={() => onSelect(null)}
    >
      {stamps.map((stamp) => {
        const rect = draft?.id === stamp.id ? draft.rect : stamp.rect;
        const handlers = (change: typeof moveBy) => ({
          onPointerDown: (event: PointerEvent) => begin(event, stamp, change),
          onPointerMove: (event: PointerEvent) => drag(event, stamp.id),
          onPointerUp: end,
          onPointerCancel: end,
        });
        return (
          <Item
            key={stamp.id}
            data-testid="stamp"
            role="option"
            aria-label="簽名項目"
            aria-selected={selected === stamp.id}
            tabIndex={0}
            style={{
              left: `${rect.x * 100}%`,
              top: `${rect.y * 100}%`,
              width: `${rect.width * 100}%`,
              height: `${rect.height * 100}%`,
            }}
            {...handlers(moveBy)}
            onFocus={() => onSelect(stamp.id)}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 0.02 : 0.004;
              const moves: Record<string, [number, number]> = {
                ArrowLeft: [-step, 0],
                ArrowRight: [step, 0],
                ArrowUp: [0, -step],
                ArrowDown: [0, step],
              };
              const move = moves[event.key];
              if (move) onChange(stamp.id, moveBy(stamp.rect, ...move));
              else if (event.key === 'Delete' || event.key === 'Backspace')
                onRemove(stamp.id);
              else return;
              event.preventDefault();
            }}
          >
            <img src={imageUrl(stamp.image)} alt="" draggable={false} />
            {selected === stamp.id && (
              <Handle data-testid="resize" {...handlers(scaleBy)} />
            )}
          </Item>
        );
      })}
    </div>
  );
}
