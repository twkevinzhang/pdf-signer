import { useState } from 'react';
import { outputName, type ToolId } from '../core/fileName';
import { useSession } from '../core/session';
import { PageList } from './PageList';
import { Thumbnails } from './Thumbnails';
import { ToolLayout } from './ToolLayout';
import { toolName } from './tools';
import { useDocument } from './useDocument';

/** Stands in for a tool until its own task replaces it. */
export function PlaceholderTool({ tool }: { tool: ToolId }) {
  const { files, finish } = useSession();
  const [file] = files;
  const doc = useDocument(file.bytes);
  const [current, setCurrent] = useState(1);
  return (
    <ToolLayout
      title={toolName(tool)}
      fileName={file.name}
      thumbnails={doc && <Thumbnails doc={doc} current={current} />}
      options={null}
      canFinish={Boolean(doc)}
      busy={false}
      onFinish={() =>
        finish({
          name: outputName(file.name, tool),
          bytes: file.bytes,
          mime: 'application/pdf',
        })
      }
    >
      {doc && <PageList doc={doc} onCurrentPage={setCurrent} />}
    </ToolLayout>
  );
}
