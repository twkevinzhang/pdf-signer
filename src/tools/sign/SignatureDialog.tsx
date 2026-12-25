import '@fontsource/caveat/latin-700.css';
import '@fontsource/dancing-script/latin-700.css';
import '@fontsource/great-vibes/latin-400.css';
import { Eraser, ImageUp } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import styled from 'styled-components';
import {
  canvasToPng,
  imageUrl,
  normalizeImage,
  textToPng,
  trimCanvas,
  type PngImage,
} from '../../core/image';
import { Alert, Button, Input, Theme } from '../../styles/DesignSystem';

const CJK = "BiauKai, 標楷體, DFKai-SB, serif";
const FONTS = [
  { name: 'Caveat', family: `Caveat, ${CJK}`, bold: true },
  { name: 'Dancing Script', family: `'Dancing Script', ${CJK}`, bold: true },
  { name: 'Great Vibes', family: `'Great Vibes', ${CJK}`, bold: false },
];
const INK = '#14213d';
const MODES = [
  ['draw', '手寫'],
  ['type', '打字'],
  ['upload', '上傳'],
] as const;

const Box = styled.dialog`
  width: min(560px, calc(100vw - 24px));
  box-sizing: border-box;
  padding: 20px;
  border: 0;
  border-radius: ${Theme.radius.large};
  color: ${Theme.colors.text};

  &::backdrop {
    background: rgba(0, 0, 0, 0.35);
  }
`;

const Tabs = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-bottom: 16px;
  border-bottom: 1px solid ${Theme.colors.border};

  button {
    min-height: 44px;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    color: ${Theme.colors.muted};
    font: inherit;
    font-weight: 650;
    cursor: pointer;
  }

  button[aria-selected='true'] {
    border-color: ${Theme.colors.primary};
    color: ${Theme.colors.text};
  }
`;

const Panel = styled.div`
  height: 240px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Pad = styled.div`
  position: relative;
  flex: 1;
  border: 1px solid ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: crosshair;
  }

  button {
    position: absolute;
    top: 8px;
    right: 8px;
  }
`;

const Choice = styled.label`
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 14px;
  border: 1px solid ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  overflow: hidden;
  font-size: 30px;
  white-space: nowrap;
  cursor: pointer;

  &:has(input:checked) {
    border-color: ${Theme.colors.primary};
  }
`;

const Upload = styled.label`
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  border: 2px dashed ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  color: ${Theme.colors.primary};
  cursor: pointer;

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  img {
    max-width: 90%;
    max-height: 200px;
  }
`;

const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
`;

function DrawPad({
  canvasRef,
  onInk,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement>;
  onInk(hasInk: boolean): void;
}) {
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current!;
    // Three times the screen size keeps the line sharp when printed.
    canvas.width = canvas.clientWidth * 3;
    canvas.height = canvas.clientHeight * 3;
  }, [canvasRef]);

  const point = (event: PointerEvent | globalThis.PointerEvent) => {
    const box = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * canvasRef.current!.width,
      y: ((event.clientY - box.top) / box.height) * canvasRef.current!.height,
    };
  };
  const line = (to: { x: number; y: number }) => {
    const context = canvasRef.current!.getContext('2d')!;
    const from = last.current ?? to;
    context.strokeStyle = INK;
    context.lineWidth = 8;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    last.current = to;
  };

  return (
    <Pad>
      <canvas
        ref={canvasRef}
        data-testid="signature-pad"
        aria-label="簽名板"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          last.current = null;
          line(point(event));
          onInk(true);
        }}
        onPointerMove={(event) => {
          if (!last.current) return;
          const steps = event.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const step of steps.length ? steps : [event]) line(point(step));
        }}
        onPointerUp={() => {
          last.current = null;
        }}
        onPointerCancel={() => {
          last.current = null;
        }}
      />
      <Button
        onClick={() => {
          const canvas = canvasRef.current!;
          canvas
            .getContext('2d')!
            .clearRect(0, 0, canvas.width, canvas.height);
          onInk(false);
        }}
      >
        <Eraser size={18} aria-hidden /> 清除
      </Button>
    </Pad>
  );
}

export function SignatureDialog({
  onClose,
  onUse,
}: {
  onClose(): void;
  onUse(image: PngImage): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<(typeof MODES)[number][0]>('draw');
  const [ink, setInk] = useState(false);
  const [text, setText] = useState('');
  const [font, setFont] = useState(FONTS[0]);
  const [upload, setUpload] = useState<PngImage | null>(null);
  const [failed, setFailed] = useState(false);

  // Opens before the pad's effect runs, which measures zero while it is hidden.
  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const ready = { draw: ink, type: Boolean(text.trim()), upload: !!upload }[
    mode
  ];

  const use = async () => {
    if (mode === 'upload' && upload) onUse(upload);
    if (mode === 'type')
      onUse(
        await textToPng(text.trim(), {
          family: font.family,
          bold: font.bold,
          sizePt: 48,
          color: INK,
        })
      );
    if (mode === 'draw') {
      const drawn = trimCanvas(canvas.current!);
      if (drawn) onUse(await canvasToPng(drawn));
    }
  };

  return (
    <Box ref={dialog} aria-label="新增簽名" onClose={onClose}>
      <Tabs role="tablist">
        {MODES.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => {
              setMode(id);
              setInk(false);
            }}
          >
            {label}
          </button>
        ))}
      </Tabs>
      <Panel role="tabpanel">
        {mode === 'draw' && <DrawPad canvasRef={canvas} onInk={setInk} />}
        {mode === 'type' && (
          <>
            <Input
              aria-label="簽名文字"
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
            {FONTS.map((item) => (
              <Choice
                key={item.name}
                style={{
                  fontFamily: item.family,
                  fontWeight: item.bold ? 700 : 400,
                }}
              >
                <input
                  type="radio"
                  name="signature-font"
                  aria-label={item.name}
                  checked={font === item}
                  onChange={() => setFont(item)}
                />
                {text || item.name}
              </Choice>
            ))}
          </>
        )}
        {mode === 'upload' && (
          <>
            <Upload>
              <input
                type="file"
                accept="image/png,image/jpeg"
                data-testid="signature-file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setFailed(false);
                  normalizeImage(file).then(setUpload, () => setFailed(true));
                }}
              />
              {upload ? (
                <img src={imageUrl(upload)} alt="簽名" />
              ) : (
                <ImageUp size={48} strokeWidth={1.5} aria-label="選擇圖片" />
              )}
            </Upload>
            {failed && <Alert role="alert">無法讀取此圖片</Alert>}
          </>
        )}
      </Panel>
      <Actions>
        <Button onClick={onClose}>取消</Button>
        <Button $primary disabled={!ready} onClick={() => void use()}>
          使用
        </Button>
      </Actions>
    </Box>
  );
}
