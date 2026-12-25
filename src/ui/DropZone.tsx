import { FileUp, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import styled from 'styled-components';
import { useSession } from '../core/session';
import { Alert, spinning, Theme } from '../styles/DesignSystem';

const Area = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 24px;
`;

const Target = styled.label<{ $over: boolean }>`
  width: min(100%, 560px);
  min-height: 280px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  border: 2px dashed
    ${(props) => (props.$over ? Theme.colors.primary : Theme.colors.border)};
  border-radius: ${Theme.radius.large};
  background: ${Theme.colors.surface};
  color: ${Theme.colors.primary};
  font-size: 20px;
  font-weight: 650;
  cursor: pointer;

  &:hover,
  &:focus-within {
    border-color: ${Theme.colors.primary};
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
`;

const Spinner = styled(LoaderCircle)`
  ${spinning}
`;

export function DropZone({ multiple = false }: { multiple?: boolean }) {
  const { openFiles, opening, error } = useSession();
  const [over, setOver] = useState(false);
  const open = (list: FileList | null) => {
    const files = [...(list ?? [])];
    void openFiles(multiple ? files : files.slice(0, 1));
  };

  return (
    <Area>
      <Target
        $over={over}
        data-testid="drop-zone"
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          if (!opening) open(event.dataTransfer.files);
        }}
      >
        <input
          type="file"
          accept="application/pdf,.pdf"
          data-testid="file-input"
          multiple={multiple}
          disabled={opening}
          onChange={(event) => {
            open(event.target.files);
            event.target.value = '';
          }}
        />
        {opening ? (
          <Spinner size={52} strokeWidth={1.5} aria-label="開啟中" />
        ) : (
          <FileUp size={52} strokeWidth={1.5} aria-hidden />
        )}
        選擇 PDF
      </Target>
      {error && <Alert role="alert">{error}</Alert>}
    </Area>
  );
}
