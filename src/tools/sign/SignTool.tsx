import { CalendarPlus, Plus, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { outputName } from '../../core/fileName';
import { imageUrl, textToPng, type PngImage } from '../../core/image';
import { useSession } from '../../core/session';
import {
  Alert,
  Button,
  Field,
  Input,
  Row,
  Select,
  Theme,
} from '../../styles/DesignSystem';
import { HistoryButtons } from '../../ui/HistoryButtons';
import { PageList } from '../../ui/PageList';
import { Thumbnails } from '../../ui/Thumbnails';
import { ToolLayout } from '../../ui/ToolLayout';
import { useDocument } from '../../ui/useDocument';
import { useHistory } from '../../ui/useHistory';
import { applyStamps, type Stamp } from './applyStamps';
import { formatDate, type DateStyle } from './formatDate';
import { SignatureDialog } from './SignatureDialog';
import { StampLayer } from './StampLayer';

const Saved = styled.button`
  height: 72px;
  padding: 8px;
  border: 1px solid ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  background: ${Theme.colors.surface};
  cursor: pointer;

  &:hover {
    border-color: ${Theme.colors.primary};
  }

  img {
    max-width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

const TEXT_DPI = 300;
const toInputDate = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

export default function SignTool() {
  const { files, finish, setDirty } = useSession();
  const [file] = files;
  const doc = useDocument(file.bytes);
  const [current, setCurrent] = useState(1);
  const history = useHistory<Stamp[]>([]);
  const stamps = history.value;
  const [selected, setSelected] = useState<string | null>(null);
  const [signatures, setSignatures] = useState<PngImage[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState(() => toInputDate(new Date()));
  const [dateStyle, setDateStyle] = useState<DateStyle>('iso');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = stamps.find((stamp) => stamp.id === selected);

  useEffect(() => setDirty(stamps.length > 0), [stamps, setDirty]);

  const pageSize = async (page: number) =>
    (await doc!.getPage(page)).getViewport({ scale: 1 });

  const place = async (image: PngImage, widthPt?: number) => {
    const page = await pageSize(current);
    const natural = widthPt ?? page.width * 0.3;
    const fit = Math.min(
      1,
      (page.width * 0.9) / natural,
      (page.height * 0.5) / ((natural * image.height) / image.width)
    );
    const width = (natural * fit) / page.width;
    const height =
      (natural * fit * image.height) / image.width / page.height;
    const stamp: Stamp = {
      id: crypto.randomUUID(),
      page: current,
      image,
      rect: { x: (1 - width) / 2, y: (1 - height) / 2, width, height },
    };
    history.set([...stamps, stamp]);
    setSelected(stamp.id);
  };

  const placeText = async (text: string) => {
    const image = await textToPng(
      text,
      {
        family: "'PingFang TC', 'Microsoft JhengHei', sans-serif",
        sizePt: 14,
        color: Theme.colors.text,
      },
      TEXT_DPI
    );
    await place(image, (image.width * 72) / TEXT_DPI);
  };

  const copyTo = async (target: string) => {
    if (!active || !doc) return;
    const pages =
      target === 'all'
        ? Array.from({ length: doc.numPages }, (_, i) => i + 1).filter(
            (page) => page !== active.page
          )
        : [Number(target)];
    const source = await pageSize(active.page);
    const copies = await Promise.all(
      pages.map(async (page) => {
        const size = await pageSize(page);
        // Keep the printed size when pages differ, unless it no longer fits.
        const fit = Math.min(
          1,
          size.width / (active.rect.width * source.width),
          size.height / (active.rect.height * source.height)
        );
        const width = (active.rect.width * source.width * fit) / size.width;
        const height = (active.rect.height * source.height * fit) / size.height;
        return {
          ...active,
          id: crypto.randomUUID(),
          page,
          rect: {
            width,
            height,
            x: Math.min(active.rect.x, 1 - width),
            y: Math.min(active.rect.y, 1 - height),
          },
        };
      })
    );
    history.set([...stamps, ...copies]);
  };

  const remove = (id: string) => {
    history.set(stamps.filter((stamp) => stamp.id !== id));
    setSelected(null);
  };

  const complete = async () => {
    setBusy(true);
    setFailed(false);
    try {
      finish({
        name: outputName(file.name, 'sign'),
        bytes: await applyStamps(file.bytes, stamps),
        mime: 'application/pdf',
      });
    } catch (error) {
      console.error(error);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      title="簽名"
      fileName={file.name}
      actions={<HistoryButtons history={history} disabled={busy} />}
      thumbnails={doc && <Thumbnails doc={doc} current={current} />}
      canFinish={stamps.length > 0}
      busy={busy && '處理中'}
      onFinish={() => void complete()}
      options={
        <>
          {active && doc && (
            <Row>
              {doc.numPages > 1 && (
                <Select
                  aria-label="複製到"
                  value=""
                  onChange={(event) => void copyTo(event.target.value)}
                >
                  <option value="" disabled>
                    複製到
                  </option>
                  <option value="all">所有頁</option>
                  {Array.from({ length: doc.numPages }, (_, i) => i + 1)
                    .filter((page) => page !== active.page)
                    .map((page) => (
                      <option key={page} value={page}>
                        第 {page} 頁
                      </option>
                    ))}
                </Select>
              )}
              <Button onClick={() => remove(active.id)}>
                <Trash2 size={18} aria-hidden /> 刪除
              </Button>
            </Row>
          )}
          <Field>
            <h2>簽名</h2>
            {signatures.map((image, index) => (
              <Saved
                key={imageUrl(image)}
                type="button"
                aria-label={`放入簽名 ${index + 1}`}
                onClick={() => void place(image)}
              >
                <img src={imageUrl(image)} alt="" />
              </Saved>
            ))}
            <Button disabled={!doc} onClick={() => setCreating(true)}>
              <Plus size={18} aria-hidden /> 新增簽名
            </Button>
          </Field>
          <Field>
            <label htmlFor="signer-name">姓名</label>
            <Row>
              <Input
                id="signer-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <Button
                aria-label="放入姓名"
                disabled={!doc || !name.trim()}
                onClick={() => void placeText(name.trim())}
              >
                <UserPlus size={18} aria-hidden />
              </Button>
            </Row>
          </Field>
          <Field>
            <label htmlFor="sign-date">日期</label>
            <Input
              id="sign-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
            <Row>
              <Select
                aria-label="日期格式"
                value={dateStyle}
                onChange={(event) =>
                  setDateStyle(event.target.value as DateStyle)
                }
              >
                {(['iso', 'roc'] as const).map((style) => (
                  <option key={style} value={style}>
                    {formatDate(new Date(`${date || '2026-01-01'}T00:00`), style)}
                  </option>
                ))}
              </Select>
              <Button
                aria-label="放入日期"
                disabled={!doc || !date}
                onClick={() =>
                  void placeText(
                    formatDate(new Date(`${date}T00:00`), dateStyle)
                  )
                }
              >
                <CalendarPlus size={18} aria-hidden />
              </Button>
            </Row>
          </Field>
          {failed && <Alert role="alert">無法完成，請再試一次</Alert>}
        </>
      }
    >
      {doc && (
        <PageList
          doc={doc}
          onCurrentPage={setCurrent}
          overlay={(page, size) => (
            <StampLayer
              stamps={stamps.filter((stamp) => stamp.page === page)}
              size={size}
              selected={selected}
              onSelect={setSelected}
              onChange={(id, rect) =>
                history.set(
                  stamps.map((stamp) =>
                    stamp.id === id ? { ...stamp, rect } : stamp
                  )
                )
              }
              onRemove={remove}
            />
          )}
        />
      )}
      {creating && (
        <SignatureDialog
          onClose={() => setCreating(false)}
          onUse={(image) => {
            setCreating(false);
            setSignatures((saved) => [...saved, image]);
            void place(image);
          }}
        />
      )}
    </ToolLayout>
  );
}
