import { Download, FileArchive, FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import styled from 'styled-components';
import type { ToolId } from '../core/fileName';
import { useSession, type ToolResult } from '../core/session';
import { Alert, Button, Input, Theme } from '../styles/DesignSystem';
import { Header } from './Header';
import { toolName, TOOLS } from './tools';

const Main = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 24px;
  padding: 24px;

  > svg {
    color: ${Theme.colors.primary};
  }
`;

const SaveRow = styled.div`
  width: min(100%, 520px);
  display: flex;
  gap: 8px;

  input {
    flex: 1;
    min-width: 0;
  }
`;

const Next = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
`;

export function ResultScreen({
  tool,
  result,
}: {
  tool: ToolId;
  result: ToolResult;
}) {
  const { continueWith, setDirty } = useSession();
  const [name, setName] = useState(result.name);
  const isPdf = result.mime === 'application/pdf';
  const extension = isPdf ? '.pdf' : '.zip';
  const stem = name.trim().replace(/\.(pdf|zip)$/i, '');
  const fileName = `${stem || 'PDF'}${extension}`;

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([result.bytes as BlobPart], { type: result.mime })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setDirty(false);
  };

  const Icon = isPdf ? FileCheck2 : FileArchive;
  return (
    <>
      <Header title={toolName(tool)} />
      <Main>
        <Icon size={72} strokeWidth={1.3} aria-hidden />
        {result.notes?.map((note) => (
          <Alert key={note} role="status">
            {note}
          </Alert>
        ))}
        <SaveRow>
          <Input
            aria-label="檔名"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button $primary onClick={download}>
            <Download size={18} aria-hidden /> 下載
          </Button>
        </SaveRow>
        {isPdf && (
          <Next data-testid="continue">
            {TOOLS.filter(({ id }) => id !== tool).map(
              ({ id, name: label, Icon: ToolIcon }) => (
                <Button key={id} onClick={() => void continueWith(id, fileName)}>
                  <ToolIcon size={18} aria-hidden /> {label}
                </Button>
              )
            )}
          </Next>
        )}
      </Main>
    </>
  );
}
