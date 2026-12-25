import {
  Brush,
  MousePointer2,
  RotateCw,
  ScanText,
  Search,
  Square,
  SquareDashed,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { redactedName } from '../../core/fileName';
import { useSession } from '../../core/session';
import { Alert, Button, Field, Input, Row } from '../../styles/DesignSystem';
import { HistoryButtons } from '../../ui/HistoryButtons';
import { PageList, scrollToPage } from '../../ui/PageList';
import { Thumbnails } from '../../ui/Thumbnails';
import { ToolLayout } from '../../ui/ToolLayout';
import { useDocument } from '../../ui/useDocument';
import { useHistory } from '../../ui/useHistory';
import { detectSensitive, findText, type TextMatch } from './detect';
import { MarkLayer, type MarkMode } from './MarkLayer';
import { MatchList, type Match } from './MatchList';
import { hasText, matchKey, readPageTexts, type PageText } from './pageTexts';
import { redactPdf, RedactVerifyError, type Mark } from './redactPdf';

/** A mark, plus what the list of found texts needs to show it. */
interface Item extends Mark {
  text?: string;
  key?: string;
  off?: boolean;
}

const BRUSHES = [
  ['小', 12],
  ['中', 24],
  ['大', 48],
] as const;

const MODES: [MarkMode, string, ReactNode][] = [
  ['brush', '塗抹', <Brush key="brush" size={18} aria-hidden />],
  ['box', '框選', <SquareDashed key="box" size={18} aria-hidden />],
  ['select', '選取', <MousePointer2 key="select" size={18} aria-hidden />],
];

const pageNames = (pages: number[]) => `第 ${pages.join('、')} 頁`;

export default function RedactTool() {
  const { files, finish, setDirty, confirm } = useSession();
  const [file] = files;
  const doc = useDocument(file.bytes);
  const [current, setCurrent] = useState(1);
  const history = useHistory<Item[]>([]);
  const items = history.value;
  // A retry may run after the marks have changed.
  const latest = useRef(items);
  latest.current = items;
  const marks = items.filter((item) => !item.off);
  const [mode, setMode] = useState<MarkMode>('brush');
  const [brush, setBrush] = useState<number>(24);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [missing, setMissing] = useState(false);
  const [blank, setBlank] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState<string | false>(false);
  const [failure, setFailure] = useState<{
    message: string;
    retry(): void;
  } | null>(null);
  const texts = useRef<PageText[] | null>(null);
  const running = useRef<AbortController | null>(null);
  const active = marks.find((mark) => mark.id === selected);
  const wholePage = marks.find(
    (mark) => mark.kind === 'page' && mark.page === current
  );

  useEffect(() => setDirty(marks.length > 0), [marks.length, setDirty]);
  useEffect(() => () => running.current?.abort(), []);

  useEffect(() => {
    if (!doc) return undefined;
    let stopped = false;
    void (async () => {
      for (let page = 1; page <= doc.numPages && !stopped; page += 1)
        if (!(await hasText(doc, page)) && !stopped)
          setBlank((pages) => new Set(pages).add(page));
    })().catch(() => undefined); // the document was closed
    return () => {
      stopped = true;
    };
  }, [doc]);

  /** Runs one job at a time, with progress, cancelling and a retry. */
  const run = async (
    label: string,
    job: (
      signal: AbortSignal,
      progress: (done: number, total: number) => void
    ) => Promise<void>
  ) => {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setFailure(null);
    setMissing(false);
    setBusy(label);
    try {
      await job(controller.signal, (done, total) =>
        setBusy(`${label} ${Math.floor((done / total) * 100)}%`)
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error(error);
        setFailure({
          message:
            error instanceof RedactVerifyError
              ? '檢查未通過，未產生檔案'
              : '無法完成',
          retry: () => void run(label, job),
        });
      }
    } finally {
      running.current = null;
      setBusy(false);
    }
  };

  const add = (added: Item[]) => {
    const known = new Set(latest.current.map((item) => item.key));
    const fresh = added.filter((item) => !item.key || !known.has(item.key));
    if (fresh.length) history.set([...latest.current, ...fresh]);
  };

  const mark = (label: string, find: (page: PageText) => TextMatch[]) =>
    run(label, async (signal, progress) => {
      texts.current ??= await readPageTexts(file.bytes, progress, signal);
      const found = texts.current.flatMap((page, index) =>
        find(page).map((match) => ({
          id: crypto.randomUUID(),
          key: matchKey(index + 1, match),
          page: index + 1,
          kind: 'match' as const,
          text: match.text,
          rects: match.rects.map(page.toView),
        }))
      );
      setMissing(!found.length);
      add(found);
    });

  const search = () => {
    if (query.trim())
      void mark('搜尋中', ({ chars }) => findText(chars, query));
  };

  const remove = (id: string) => {
    // A found text stays in the list, so that it can be ticked again.
    history.set(
      items.flatMap((item) => {
        if (item.id !== id) return [item];
        return item.kind === 'match' ? [{ ...item, off: true }] : [];
      })
    );
    setSelected(null);
  };

  const toggle = (id: string) =>
    history.set(
      items.map((item) => (item.id === id ? { ...item, off: !item.off } : item))
    );

  const toggleWholePage = () => {
    if (wholePage) {
      remove(wholePage.id);
      return;
    }
    add([
      {
        id: crypto.randomUUID(),
        page: current,
        kind: 'page',
        rects: [{ x: 0, y: 0, width: 1, height: 1 }],
      },
    ]);
  };

  const show = ({ id, page }: Match) => {
    const node = document.querySelector(`[data-mark="${id}"]`);
    if (!node) {
      scrollToPage(page);
      return;
    }
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    setSelected(id);
  };

  const complete = () =>
    run('處理中', async (signal, progress) => {
      const wanted = latest.current.filter((item) => !item.off);
      const result = await redactPdf(file.bytes, wanted, {
        signal,
        onProgress: progress,
        confirmRaster: (pages) => confirm(`${pageNames(pages)}將轉為圖片`),
      });
      if (!result) return;
      finish({
        name: redactedName(file.name, result.removedTexts),
        bytes: result.bytes,
        mime: 'application/pdf',
        notes: result.rasterPages.length
          ? [`${pageNames(result.rasterPages)}已轉為圖片`]
          : undefined,
      });
    });

  const matches: Match[] = items
    .filter((item) => item.kind === 'match')
    .map(({ id, page, text = '', off }) => ({ id, page, text, checked: !off }));

  return (
    <ToolLayout
      title="馬賽克"
      fileName={file.name}
      actions={<HistoryButtons history={history} disabled={Boolean(busy)} />}
      thumbnails={
        doc && (
          <Thumbnails
            doc={doc}
            current={current}
            badge={(page) => blank.has(page) && <span>無文字</span>}
          />
        )
      }
      canFinish={marks.length > 0}
      busy={busy}
      onFinish={() => void complete()}
      onCancel={() => running.current?.abort()}
      options={
        <>
          {failure && (
            <Alert role="alert">
              <Row style={{ alignItems: 'center' }}>
                <span style={{ flex: 1 }}>{failure.message}</span>
                <Button onClick={failure.retry}>
                  <RotateCw size={18} aria-hidden /> 重試
                </Button>
              </Row>
            </Alert>
          )}
          <Field>
            <Row role="radiogroup" aria-label="標記方式">
              {MODES.map(([value, label, icon]) => (
                <Button
                  key={value}
                  role="radio"
                  aria-checked={mode === value}
                  style={{ flex: 1, padding: '0 8px' }}
                  onClick={() => setMode(value)}
                >
                  {icon} {label}
                </Button>
              ))}
            </Row>
            {mode === 'brush' && (
              <Row role="radiogroup" aria-label="筆刷">
                {BRUSHES.map(([label, points]) => (
                  <Button
                    key={points}
                    role="radio"
                    aria-label={label}
                    aria-checked={brush === points}
                    style={{ flex: 1 }}
                    onClick={() => setBrush(points)}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 6 + points / 3,
                        height: 6 + points / 3,
                        borderRadius: '50%',
                        background: 'currentColor',
                      }}
                    />
                  </Button>
                ))}
              </Row>
            )}
            <Row>
              <Button
                aria-pressed={Boolean(wholePage)}
                disabled={!doc}
                style={{ flex: 1 }}
                onClick={toggleWholePage}
              >
                <Square size={18} aria-hidden /> 整頁
              </Button>
              <Button
                disabled={!active}
                style={{ flex: 1 }}
                onClick={() => active && remove(active.id)}
              >
                <Trash2 size={18} aria-hidden /> 刪除
              </Button>
            </Row>
          </Field>
          <Field>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                search();
              }}
            >
              <Row>
                <Input
                  aria-label="搜尋"
                  type="search"
                  placeholder="搜尋"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <Button
                  aria-label="標記搜尋結果"
                  disabled={!query.trim()}
                  onClick={search}
                >
                  <Search size={18} aria-hidden />
                </Button>
              </Row>
            </form>
            <Button
              disabled={!doc}
              onClick={() =>
                void mark('檢測中', ({ chars }) => detectSensitive(chars))
              }
            >
              <ScanText size={18} aria-hidden /> 自動檢測
            </Button>
            {missing && <Alert role="status">找不到</Alert>}
            {matches.length > 0 && (
              <MatchList matches={matches} onToggle={toggle} onShow={show} />
            )}
          </Field>
        </>
      }
    >
      {doc && (
        <PageList
          doc={doc}
          onCurrentPage={setCurrent}
          overlay={(page, size) => (
            <MarkLayer
              page={page}
              size={size}
              mode={mode}
              brush={brush}
              marks={marks.filter((item) => item.page === page)}
              selected={selected}
              onSelect={setSelected}
              onAdd={(added) => {
                add([added]);
                setSelected(added.id);
              }}
              onChange={(id, rect) =>
                history.set(
                  items.map((item) =>
                    item.id === id ? { ...item, rects: [rect] } : item
                  )
                )
              }
              onRemove={remove}
            />
          )}
        />
      )}
    </ToolLayout>
  );
}
