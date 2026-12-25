import { useEffect, useRef, type ReactNode } from 'react';
import styled from 'styled-components';
import type { PDFDocumentProxy } from '../core/pdfjs';
import { Theme } from '../styles/DesignSystem';
import { PageView } from './PageView';
import { scrollToPage } from './PageList';

const Item = styled.button`
  position: relative;
  flex: none;
  width: 104px;
  padding: 6px;
  border: 2px solid transparent;
  border-radius: ${Theme.radius.small};
  background: none;
  color: ${Theme.colors.muted};
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &[aria-current='true'],
  &[aria-pressed='true'] {
    border-color: ${Theme.colors.primary};
    color: ${Theme.colors.primary};
  }

  @media (max-width: 760px) {
    width: 64px;
    padding: 4px;
  }
`;

const Badge = styled.span`
  display: block;
  margin-top: 4px;
`;

export function Thumbnails({
  doc,
  current,
  badge,
  selected,
  onSelect = scrollToPage,
}: {
  doc: PDFDocumentProxy;
  current?: number;
  badge?: (page: number) => ReactNode;
  selected?: (page: number) => boolean;
  onSelect?: (page: number) => void;
}) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current]);

  return (
    <>
      {Array.from({ length: doc.numPages }, (_, index) => index + 1).map(
        (page) => (
          <Item
            key={page}
            type="button"
            ref={page === current ? active : undefined}
            aria-label={`第 ${page} 頁`}
            aria-current={page === current || undefined}
            aria-pressed={selected?.(page)}
            onClick={() => onSelect(page)}
          >
            <PageView doc={doc} page={page} />
            <Badge>{page}</Badge>
            {badge?.(page)}
          </Item>
        )
      )}
    </>
  );
}
