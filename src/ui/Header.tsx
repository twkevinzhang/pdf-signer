import { Home } from 'lucide-react';
import type { ReactNode } from 'react';
import styled from 'styled-components';
import { Theme } from '../styles/DesignSystem';

const Bar = styled.header`
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  flex: none;
  box-sizing: border-box;
  padding: 0 16px;
  background: ${Theme.colors.surface};
  border-bottom: 1px solid ${Theme.colors.border};

  a {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: ${Theme.radius.small};
    color: ${Theme.colors.text};
  }

  a:hover {
    background: ${Theme.colors.background};
  }

  h1 {
    margin: 0;
    font-size: 18px;
    white-space: nowrap;
  }
`;

const Spacer = styled.div`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: ${Theme.colors.muted};
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export function Header({
  title,
  fileName,
  children,
}: {
  title: string;
  fileName?: string;
  children?: ReactNode;
}) {
  return (
    <Bar>
      <a href="#/" aria-label="首頁">
        <Home size={20} />
      </a>
      <h1>{title}</h1>
      <Spacer>{fileName}</Spacer>
      {children}
    </Bar>
  );
}
