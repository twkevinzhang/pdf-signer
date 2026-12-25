import { CheckCircle2, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { outputName } from '../../core/fileName';
import { pageNames, prepareForCopy } from '../../core/prepareForCopy';
import { useSession } from '../../core/session';
import {
  Alert,
  Button,
  Field,
  IconButton,
  Input,
  Row,
  Theme,
} from '../../styles/DesignSystem';
import { PageList } from '../../ui/PageList';
import { Thumbnails } from '../../ui/Thumbnails';
import { ToolLayout } from '../../ui/ToolLayout';
import { useDocument } from '../../ui/useDocument';
import { everyN, fileNames, pagesOf, parseRange } from './ranges';
import { splitPdf } from './splitPdf';

type Mode = 'ranges' | 'every' | 'pick';

const MODES: [Mode, string][] = [
  ['ranges', '範圍'],
  ['every', '每 N 頁'],
  ['pick', '挑選'],
];

const Left = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(245, 245, 247, 0.78);
`;

const Pick = styled.button`
  position: absolute;
  inset: 0;
  width: 100%;
  padding: 0;
  border: 3px solid transparent;
  background: rgba(245, 245, 247, 0.55);
  color: ${Theme.colors.primary};
  cursor: pointer;

  &[aria-pressed='true'] {
    border-color: ${Theme.colors.primary};
    background: none;
  }

  svg {
    position: absolute;
    top: 12px;
    right: 12px;
    fill: white;
  }
`;

export default function SplitTool() {
  const { files, finish, setDirty, confirm } = useSession();
  const [file] = files;
  const pageCount = file.info.pageCount;
  const doc = useDocument(file.bytes);
  const [current, setCurrent] = useState(1);
  const [mode, setMode] = useState<Mode>('ranges');
  const [inputs, setInputs] = useState([{ id: 0, text: '' }]);
  const [every, setEvery] = useState('1');
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const parsed = inputs.map(({ text }) => parseRange(text, pageCount));
  const size = /^\d+$/.test(every) ? Number(every) : 0;
  const ranges =
    mode === 'every' ? (size > 0 ? everyN(pageCount, size) : []) : parsed;
  const valid = ranges.filter((range) => range !== null);
  const groups =
    mode === 'pick'
      ? picked.size
        ? [[...picked].sort((a, b) => a - b)]
        : []
      : valid.map(pagesOf);
  const isReady =
    groups.length > 0 && (mode === 'pick' || valid.length === ranges.length);
  const used = new Set(groups.flat());

  const touched = picked.size > 0 || inputs.length > 1 || inputs[0].text !== '';
  useEffect(() => setDirty(touched), [touched, setDirty]);

  const toggle = (page: number) =>
    setPicked((pages) => {
      const next = new Set(pages);
      if (!next.delete(page)) next.add(page);
      return next;
    });

  const complete = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const bytes = await prepareForCopy(file, (pages) =>
        confirm(`${pageNames(pages)}將轉為圖片`)
      );
      if (!bytes) {
        setBusy(false);
        return;
      }
      const parts = await splitPdf(bytes, groups);
      const names =
        mode === 'pick'
          ? [outputName(file.name, 'split')]
          : fileNames(file.name, valid);
      if (parts.length === 1) {
        finish({ name: names[0], bytes: parts[0], mime: 'application/pdf' });
        return;
      }
      const { zipSync } = await import('fflate');
      finish({
        name: outputName(file.name, 'split').replace(/\.pdf$/, '.zip'),
        // PDF is compressed already.
        bytes: zipSync(
          Object.fromEntries(parts.map((part, i) => [names[i], part])),
          { level: 0 }
        ),
        mime: 'application/zip',
      });
    } catch (error) {
      console.error(error);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      title="分割"
      fileName={file.name}
      thumbnails={
        doc && (
          <Thumbnails
            doc={doc}
            current={mode === 'pick' ? undefined : current}
            selected={mode === 'pick' ? (page) => picked.has(page) : undefined}
            onSelect={mode === 'pick' ? toggle : undefined}
          />
        )
      }
      canFinish={isReady}
      busy={busy && '處理中'}
      onFinish={() => void complete()}
      options={
        <>
          <Row role="radiogroup" aria-label="分割方式">
            {MODES.map(([value, label]) => (
              <Button
                key={value}
                role="radio"
                aria-checked={mode === value}
                style={{ flex: 1, padding: '0 8px' }}
                onClick={() => setMode(value)}
              >
                {label}
              </Button>
            ))}
          </Row>
          {mode === 'ranges' && (
            <Field>
              {inputs.map(({ id, text }, index) => (
                <Row key={id}>
                  <Input
                    aria-label={`範圍 ${index + 1}`}
                    aria-invalid={text !== '' && !parsed[index]}
                    placeholder={`1-${pageCount}`}
                    value={text}
                    style={
                      text !== '' && !parsed[index]
                        ? { borderColor: Theme.colors.danger }
                        : undefined
                    }
                    onChange={(event) =>
                      setInputs(
                        inputs.map((item) =>
                          item.id === id
                            ? { id, text: event.target.value }
                            : item
                        )
                      )
                    }
                  />
                  {inputs.length > 1 && (
                    <IconButton
                      aria-label={`移除第 ${index + 1} 個範圍`}
                      onClick={() =>
                        setInputs(inputs.filter((item) => item.id !== id))
                      }
                    >
                      <X size={18} />
                    </IconButton>
                  )}
                </Row>
              ))}
              <Button
                onClick={() =>
                  setInputs([
                    ...inputs,
                    { id: Math.max(...inputs.map((i) => i.id)) + 1, text: '' },
                  ])
                }
              >
                <Plus size={18} aria-hidden /> 新增範圍
              </Button>
            </Field>
          )}
          {mode === 'every' && (
            <Input
              aria-label="頁數"
              type="number"
              min={1}
              max={pageCount}
              value={every}
              onChange={(event) => setEvery(event.target.value)}
            />
          )}
          {mode === 'pick' && (
            <Row>
              <Button
                style={{ flex: 1 }}
                onClick={() =>
                  setPicked(new Set(pagesOf({ from: 1, to: pageCount })))
                }
              >
                全選
              </Button>
              <Button
                style={{ flex: 1 }}
                disabled={!picked.size}
                onClick={() => setPicked(new Set())}
              >
                清除
              </Button>
            </Row>
          )}
          {failed && <Alert role="alert">無法完成，請再試一次</Alert>}
        </>
      }
    >
      {doc && (
        <PageList
          doc={doc}
          onCurrentPage={setCurrent}
          overlay={(page) =>
            mode === 'pick' ? (
              <Pick
                type="button"
                aria-label={`挑選第 ${page} 頁`}
                aria-pressed={picked.has(page)}
                onClick={() => toggle(page)}
              >
                {picked.has(page) && <CheckCircle2 size={36} aria-hidden />}
              </Pick>
            ) : (
              used.size > 0 && !used.has(page) && <Left />
            )
          }
        />
      )}
    </ToolLayout>
  );
}
