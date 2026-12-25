import type { ReactNode } from 'react';
import styled from 'styled-components';
import { useSession } from '../core/session';
import { Button, Theme } from '../styles/DesignSystem';
import { Header } from './Header';

const Frame = styled.div`
  height: 100dvh;
  display: flex;
  flex-direction: column;
`;

const Body = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 320px;

  @media (max-width: 760px) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
  }
`;

const Strip = styled.aside`
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 12px;
  border-right: 1px solid ${Theme.colors.border};
  background: ${Theme.colors.surface};

  @media (max-width: 760px) {
    flex-direction: row;
    padding: 8px;
    border-right: 0;
    border-bottom: 1px solid ${Theme.colors.border};
  }
`;

const Stage = styled.main`
  overflow: auto;
  padding: 24px;

  @media (max-width: 760px) {
    grid-row: 2;
    padding: 12px;
  }
`;

const Side = styled.section`
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid ${Theme.colors.border};
  background: ${Theme.colors.surface};

  @media (max-width: 760px) {
    grid-row: 3;
    max-height: 44dvh;
    border-left: 0;
    border-top: 1px solid ${Theme.colors.border};
  }
`;

const Options = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px;

  @media (max-width: 760px) {
    gap: 14px;
    padding: 14px;
  }
`;

const Finish = styled.div`
  flex: none;
  display: flex;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid ${Theme.colors.border};

  button {
    flex: 1;
    min-height: 48px;
    font-size: 17px;
  }

  @media (max-width: 760px) {
    padding: 10px 14px;
  }
`;

export interface ToolLayoutProps {
  title: string;
  fileName?: string;
  actions?: ReactNode;
  thumbnails?: ReactNode;
  options: ReactNode;
  children: ReactNode;
  canFinish: boolean;
  /** Text shown while working, or false when idle. */
  busy: string | false;
  onFinish(): void;
  onCancel?(): void;
}

export function ToolLayout({
  title,
  fileName,
  actions,
  thumbnails,
  options,
  children,
  canFinish,
  busy,
  onFinish,
  onCancel,
}: ToolLayoutProps) {
  const { files, confirm } = useSession();
  // React 18 has no typed `inert` prop; the attribute itself is what matters.
  const frozen = (busy ? { inert: '' } : {}) as object;
  const finish = async () => {
    const signed = files.some((file) => file.info.hasSignature);
    if (signed && !(await confirm('原有的數位簽章將失效'))) return;
    onFinish();
  };

  return (
    <Frame>
      <Header title={title} fileName={fileName}>
        {actions}
      </Header>
      <Body>
        {thumbnails ? (
          <Strip data-testid="thumbnails" aria-label="頁面">
            {thumbnails}
          </Strip>
        ) : (
          <div />
        )}
        <Stage {...frozen}>{children}</Stage>
        <Side data-testid="options" aria-label="選項">
          <Options {...frozen}>{options}</Options>
          <Finish data-testid="finish">
            {busy && onCancel && <Button onClick={onCancel}>取消</Button>}
            <Button
              $primary
              disabled={!canFinish || Boolean(busy)}
              onClick={() => void finish()}
            >
              {busy || '完成'}
            </Button>
          </Finish>
        </Side>
      </Body>
    </Frame>
  );
}
