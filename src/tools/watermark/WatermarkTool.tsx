import {
  Bold,
  Grid3x3,
  ImageUp,
  Italic,
  Layers,
  Type,
  Underline,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { outputName } from '../../core/fileName';
import {
  imageUrl,
  normalizeImage,
  textToPng,
  type PngImage,
} from '../../core/image';
import { useSession } from '../../core/session';
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
  Row,
  Select,
  Theme,
} from '../../styles/DesignSystem';
import { PageList } from '../../ui/PageList';
import type { ViewSize } from '../../ui/PageView';
import { Thumbnails } from '../../ui/Thumbnails';
import { ToolLayout } from '../../ui/ToolLayout';
import { useDocument } from '../../ui/useDocument';
import { applyWatermark } from './applyWatermark';
import { placements, type Anchor, type WatermarkOptions } from './layout';

const TEXT_DPI = 300;
const FONTS = {
  黑體: "'PingFang TC', 'Microsoft JhengHei', sans-serif",
  明體: "'Songti TC', PMingLiU, serif",
};
const ANCHORS: [Anchor, string][] = [
  ['tl', '左上'],
  ['tc', '正上'],
  ['tr', '右上'],
  ['ml', '正左'],
  ['mc', '正中'],
  ['mr', '正右'],
  ['bl', '左下'],
  ['bc', '正下'],
  ['br', '右下'],
];

const Positions = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 40px) 1fr;
  gap: 4px;

  button {
    width: 40px;
    height: 32px;
    min-height: 0;
    padding: 0;
    border: 1px solid ${Theme.colors.border};
    border-radius: 6px;
    background: ${Theme.colors.surface};
    cursor: pointer;
  }

  button[aria-checked='true'] {
    border-color: ${Theme.colors.primary};
    background: ${Theme.colors.primary};
  }

  > button:last-child {
    grid-column: 4;
    grid-row: 1 / 4;
    width: auto;
    height: auto;
    margin-left: 8px;
    font: inherit;
    font-size: 15px;
    font-weight: 600;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  > button:last-child[aria-checked='true'] {
    background: none;
    color: ${Theme.colors.primary};
  }
`;

const Color = styled(Input)`
  flex: 0 0 52px !important;
  padding: 4px;
`;

const Upload = styled.label`
  position: relative;
  display: grid;
  place-items: center;
  height: 112px;
  border: 2px dashed ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  color: ${Theme.colors.primary};
  cursor: pointer;

  &:focus-within,
  &:hover {
    border-color: ${Theme.colors.primary};
  }

  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  img {
    max-width: 90%;
    max-height: 92px;
  }
`;

const Range = styled.div`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 8px;
  font-size: 15px;
  font-weight: 650;

  span {
    color: ${Theme.colors.muted};
    font-weight: 400;
  }

  input {
    grid-column: 1 / 3;
    width: 100%;
    margin: 0;
    accent-color: ${Theme.colors.primary};
  }
`;

const Marks = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;

  img {
    position: absolute;
  }
`;

function Preview({
  size,
  options,
}: {
  size: ViewSize;
  options: WatermarkOptions;
}) {
  const page = { width: size.widthPt, height: size.heightPt };
  return (
    <Marks
      data-testid="watermark"
      style={{
        // Shows what is on the page through the mark, as if it were below.
        mixBlendMode: options.layer === 'under' ? 'multiply' : undefined,
      }}
    >
      {placements(page, options).map((rect, i) => (
        <img
          key={i}
          src={imageUrl(options.image)}
          alt=""
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.width * 100}%`,
            height: `${rect.height * 100}%`,
            opacity: options.opacity,
            transform: `rotate(${-options.angle}deg)`,
          }}
        />
      ))}
    </Marks>
  );
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value || min, min), max);

export default function WatermarkTool() {
  const { files, finish, setDirty } = useSession();
  const [file] = files;
  const doc = useDocument(file.bytes);
  const pageCount = file.info.pageCount;
  const [current, setCurrent] = useState(1);
  const [kind, setKind] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [style, setStyle] = useState({
    font: '黑體' as keyof typeof FONTS,
    bold: false,
    italic: false,
    underline: false,
    color: '#6e6e73',
  });
  const [textSize, setTextSize] = useState('48');
  const [drawn, setDrawn] = useState<{ key: string; image: PngImage } | null>(
    null
  );
  const [picture, setPicture] = useState<PngImage | null>(null);
  const [pictureSize, setPictureSize] = useState('200');
  const [anchor, setAnchor] = useState<Anchor>('mc');
  const [tile, setTile] = useState(false);
  const [transparency, setTransparency] = useState(50);
  const [angle, setAngle] = useState(45);
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState(String(pageCount));
  const [layer, setLayer] = useState<'over' | 'under'>('over');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const content = text.trim();
  const sizePt = clamp(Number(textSize), 6, 200);
  const key = JSON.stringify([content, sizePt, style]);
  useEffect(() => {
    if (!content) return undefined;
    let stopped = false;
    const { font, ...rest } = style;
    textToPng(content, { family: FONTS[font], sizePt, ...rest }, TEXT_DPI).then(
      (image) => {
        if (!stopped) setDrawn({ key, image });
      },
      (error) => {
        console.error(error);
        if (!stopped) setFailed('無法產生文字');
      }
    );
    return () => {
      stopped = true;
    };
    // `key` stands for the text and its style.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const image = kind === 'image' ? picture : content ? drawn?.image : null;
  // While new text is being drawn the preview still shows the old one.
  const isCurrent = kind === 'image' || drawn?.key === key;
  const isPage = (value: string) =>
    /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= pageCount;
  const validPages = isPage(from) && isPage(to) && Number(from) <= Number(to);

  const options = useMemo<WatermarkOptions | null>(
    () =>
      image && validPages
        ? {
            image,
            widthPt:
              kind === 'image'
                ? clamp(Number(pictureSize), 10, 2000)
                : (image.width * 72) / TEXT_DPI,
            anchor,
            tile,
            opacity: 1 - transparency / 100,
            angle,
            from: Number(from),
            to: Number(to),
            layer,
          }
        : null,
    [
      image,
      validPages,
      kind,
      pictureSize,
      anchor,
      tile,
      transparency,
      angle,
      from,
      to,
      layer,
    ]
  );

  useEffect(() => setDirty(Boolean(image)), [image, setDirty]);

  const complete = async () => {
    if (!options) return;
    setBusy(true);
    setFailed(null);
    try {
      finish({
        name: outputName(file.name, 'watermark'),
        bytes: await applyWatermark(file.bytes, options),
        mime: 'application/pdf',
      });
    } catch (error) {
      console.error(error);
      setFailed('無法完成，請再試一次');
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      title="浮水印"
      fileName={file.name}
      thumbnails={doc && <Thumbnails doc={doc} current={current} />}
      canFinish={Boolean(options) && isCurrent}
      busy={busy && '處理中'}
      onFinish={() => void complete()}
      options={
        <>
          <Row role="radiogroup" aria-label="種類">
            <Button
              role="radio"
              aria-checked={kind === 'text'}
              style={{ flex: 1 }}
              onClick={() => setKind('text')}
            >
              <Type size={18} aria-hidden /> 文字
            </Button>
            <Button
              role="radio"
              aria-checked={kind === 'image'}
              style={{ flex: 1 }}
              onClick={() => setKind('image')}
            >
              <ImageUp size={18} aria-hidden /> 圖片
            </Button>
          </Row>
          {kind === 'text' ? (
            <Field>
              <Input
                aria-label="文字內容"
                placeholder="文字"
                maxLength={100}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <Row>
                <Select
                  aria-label="字型"
                  value={style.font}
                  onChange={(event) =>
                    setStyle({
                      ...style,
                      font: event.target.value as keyof typeof FONTS,
                    })
                  }
                >
                  {Object.keys(FONTS).map((font) => (
                    <option key={font}>{font}</option>
                  ))}
                </Select>
                <Input
                  aria-label="大小"
                  type="number"
                  min={6}
                  max={200}
                  value={textSize}
                  onChange={(event) => setTextSize(event.target.value)}
                />
              </Row>
              <Row>
                {(
                  [
                    ['bold', '粗體', Bold],
                    ['italic', '斜體', Italic],
                    ['underline', '底線', Underline],
                  ] as const
                ).map(([name, label, Icon]) => (
                  <IconButton
                    key={name}
                    aria-label={label}
                    aria-pressed={style[name]}
                    onClick={() => setStyle({ ...style, [name]: !style[name] })}
                  >
                    <Icon size={20} />
                  </IconButton>
                ))}
                <Color
                  aria-label="顏色"
                  type="color"
                  value={style.color}
                  onChange={(event) =>
                    setStyle({ ...style, color: event.target.value })
                  }
                />
              </Row>
            </Field>
          ) : (
            <Field>
              <Upload>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  aria-label="選擇圖片"
                  data-testid="watermark-image"
                  onChange={(event) => {
                    const chosen = event.target.files?.[0];
                    if (!chosen) return;
                    setFailed(null);
                    normalizeImage(chosen).then(setPicture, () =>
                      setFailed('無法讀取圖片')
                    );
                  }}
                />
                {picture ? (
                  <img src={imageUrl(picture)} alt="" />
                ) : (
                  <ImageUp size={40} strokeWidth={1.5} aria-hidden />
                )}
              </Upload>
              <Input
                aria-label="大小"
                type="number"
                min={10}
                max={2000}
                value={pictureSize}
                onChange={(event) => setPictureSize(event.target.value)}
              />
            </Field>
          )}
          <Positions role="radiogroup" aria-label="位置">
            {ANCHORS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-label={label}
                title={label}
                aria-checked={!tile && anchor === value}
                onClick={() => {
                  setTile(false);
                  setAnchor(value);
                }}
              />
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={tile}
              onClick={() => setTile(true)}
            >
              <Grid3x3 size={18} aria-hidden /> 滿版
            </button>
          </Positions>
          <Range>
            透明度 <span>{transparency}%</span>
            <input
              type="range"
              aria-label="透明度"
              min={0}
              max={95}
              step={5}
              value={transparency}
              onChange={(event) => setTransparency(Number(event.target.value))}
            />
          </Range>
          <Range>
            角度 <span>{angle}°</span>
            <input
              type="range"
              aria-label="角度"
              min={-90}
              max={90}
              step={5}
              value={angle}
              onChange={(event) => setAngle(Number(event.target.value))}
            />
          </Range>
          <Field>
            <h2>頁碼</h2>
            <Row style={{ alignItems: 'center' }}>
              <Input
                aria-label="起始頁"
                type="number"
                min={1}
                max={pageCount}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
              –
              <Input
                aria-label="結束頁"
                type="number"
                min={1}
                max={pageCount}
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </Row>
          </Field>
          <Row role="radiogroup" aria-label="圖層">
            {(
              [
                ['over', '上方'],
                ['under', '下方'],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                role="radio"
                aria-checked={layer === value}
                style={{ flex: 1 }}
                onClick={() => setLayer(value)}
              >
                <Layers size={18} aria-hidden /> {label}
              </Button>
            ))}
          </Row>
          {failed && <Alert role="alert">{failed}</Alert>}
        </>
      }
    >
      {doc && (
        <PageList
          doc={doc}
          onCurrentPage={setCurrent}
          overlay={(page, size) =>
            options &&
            page >= options.from &&
            page <= options.to && <Preview size={size} options={options} />
          }
        />
      )}
    </ToolLayout>
  );
}
