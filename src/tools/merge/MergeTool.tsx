import {
  closestCenter,
  DndContext,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { FilePlus2, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import styled from 'styled-components';
import { outputName } from '../../core/fileName';
import { pageNames, prepareForCopy } from '../../core/prepareForCopy';
import { useSession, type PdfFile } from '../../core/session';
import { Alert, IconButton, Theme } from '../../styles/DesignSystem';
import { PageView } from '../../ui/PageView';
import { ToolLayout } from '../../ui/ToolLayout';
import { useDocument } from '../../ui/useDocument';
import { mergePdfs } from './mergePdfs';

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 16px;
  max-width: 980px;
  margin: 0 auto;
`;

const Card = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  height: 252px;
  padding: 14px 12px 10px;
  border: 2px solid transparent;
  border-radius: ${Theme.radius.medium};
  background: ${Theme.colors.surface};
  box-shadow: ${Theme.shadows.soft};
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;

  &[data-over='true'] {
    border-color: ${Theme.colors.primary};
  }

  &[data-dragging='true'] {
    z-index: 2;
    opacity: 0.85;
    cursor: grabbing;
    box-shadow: ${Theme.shadows.medium};
  }

  p {
    margin: 0;
    overflow: hidden;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 600;
  }

  small {
    color: ${Theme.colors.muted};
    text-align: center;
    font-size: 13px;
  }

  ${IconButton} {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 36px;
    height: 36px;
    background: ${Theme.colors.surface};
  }
`;

const Cover = styled.div`
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  align-items: flex-start;
  justify-content: center;

  > div {
    width: 112px;
  }
`;

const Add = styled.label`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 72px;
  border: 2px dashed ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  color: ${Theme.colors.primary};
  font-weight: 600;
  cursor: pointer;

  &:hover,
  &:focus-within {
    border-color: ${Theme.colors.primary};
  }

  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
`;

function FileCard({
  file,
  onRemove,
  onKeyDown,
}: {
  file: PdfFile;
  onRemove(): void;
  onKeyDown(event: KeyboardEvent): void;
}) {
  const doc = useDocument(file.bytes);
  const drag = useDraggable({ id: file.id });
  const drop = useDroppable({ id: file.id });
  const { transform } = drag;
  return (
    <Card
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.listeners}
      data-testid="file-card"
      data-file={file.id}
      data-over={drop.isOver && !drag.isDragging}
      data-dragging={drag.isDragging}
      role="listitem"
      tabIndex={0}
      aria-label={file.name}
      style={{
        transform: transform
          ? `translate(${transform.x}px, ${transform.y}px)`
          : undefined,
      }}
      onKeyDown={onKeyDown}
    >
      <Cover>
        <div>{doc && <PageView doc={doc} page={1} />}</div>
      </Cover>
      <p title={file.name}>{file.name}</p>
      <small>{file.info.pageCount} 頁</small>
      <IconButton
        aria-label={`移除 ${file.name}`}
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={onRemove}
      >
        <X size={18} />
      </IconButton>
    </Card>
  );
}

const silent = () => undefined;
/** The cards have their own keyboard handling and need no English hints. */
const QUIET = {
  announcements: {
    onDragStart: silent,
    onDragOver: silent,
    onDragEnd: silent,
    onDragCancel: silent,
  },
  screenReaderInstructions: { draggable: '' },
};

export default function MergeTool() {
  const {
    files,
    setFiles,
    openFiles,
    opening,
    error,
    finish,
    setDirty,
    confirm,
  } = useSession();
  const [busy, setBusy] = useState<string | false>(false);
  const [failed, setFailed] = useState(false);
  const moved = useRef<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short press tells dragging a card from scrolling the list.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    })
  );

  useEffect(() => setDirty(files.length > 1), [files.length, setDirty]);
  useEffect(() => {
    // Moving a card in the document drops its focus.
    if (!moved.current) return;
    document
      .querySelector<HTMLElement>(`[data-file="${moved.current}"]`)
      ?.focus();
    moved.current = null;
  }, [files]);

  const move = (id: string, to: number) => {
    const from = files.findIndex((file) => file.id === id);
    if (from < 0 || to < 0 || to >= files.length || from === to) return;
    const next = [...files];
    next.splice(to, 0, ...next.splice(from, 1));
    setFiles(next);
  };

  const complete = async () => {
    setBusy('處理中');
    setFailed(false);
    try {
      const ready: Uint8Array[] = [];
      for (const file of files) {
        const bytes = await prepareForCopy(file, (pages) =>
          confirm(`${file.name} ${pageNames(pages)}將轉為圖片`)
        );
        if (!bytes) {
          setBusy(false);
          return;
        }
        ready.push(bytes);
      }
      finish({
        name: outputName(files[0].name, 'merge'),
        bytes: await mergePdfs(ready),
        mime: 'application/pdf',
      });
    } catch (cause) {
      console.error(cause);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      title="合併"
      canFinish={files.length > 1 && !opening}
      busy={busy}
      onFinish={() => void complete()}
      options={
        <>
          <Add>
            <input
              type="file"
              accept="application/pdf,.pdf"
              multiple
              disabled={opening}
              aria-label="新增檔案"
              data-testid="add-files"
              onChange={(event) => {
                void openFiles([...(event.target.files ?? [])], true);
                event.target.value = '';
              }}
            />
            <FilePlus2 size={20} aria-hidden />{' '}
            {opening ? '開啟中' : '新增檔案'}
          </Add>
          {error && <Alert role="alert">{error}</Alert>}
          {failed && <Alert role="alert">無法完成，請再試一次</Alert>}
        </>
      }
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={QUIET}
        onDragEnd={({ active, over }) =>
          over &&
          move(
            String(active.id),
            files.findIndex((file) => file.id === over.id)
          )
        }
      >
        <Grid role="list">
          {files.map((file, index) => (
            <FileCard
              key={file.id}
              file={file}
              onRemove={() =>
                setFiles(files.filter((item) => item.id !== file.id))
              }
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                const steps: Record<string, number> = {
                  ArrowLeft: -1,
                  ArrowUp: -1,
                  ArrowRight: 1,
                  ArrowDown: 1,
                };
                const step = steps[event.key];
                if (!step) return;
                event.preventDefault();
                moved.current = file.id;
                move(file.id, index + step);
              }}
            />
          ))}
        </Grid>
      </DndContext>
    </ToolLayout>
  );
}
