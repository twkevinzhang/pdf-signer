import { useEffect, useRef, type ReactNode } from 'react';
import styled from 'styled-components';
import type { PDFDocumentProxy } from '../core/pdfjs';
import { PageView, type ViewSize } from './PageView';

const Pages = styled.div`
  width: min(100%, 860px);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

export function scrollToPage(page: number): void {
  document
    .getElementById(`page-${page}`)
    ?.scrollIntoView({ block: 'start', behavior: 'instant' });
}

export function PageList({
  doc,
  overlay,
  onCurrentPage,
}: {
  doc: PDFDocumentProxy;
  overlay?: (page: number, size: ViewSize) => ReactNode;
  onCurrentPage(page: number): void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The page crossing the middle of the screen is the current one.
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.filter((item) => item.isIntersecting).pop();
        if (entry) onCurrentPage(Number(entry.target.id.slice(5)));
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );
    for (const node of list.current!.children) observer.observe(node);
    return () => observer.disconnect();
  }, [doc, onCurrentPage]);

  return (
    <Pages ref={list}>
      {Array.from({ length: doc.numPages }, (_, index) => index + 1).map(
        (page) => (
          <div key={page} id={`page-${page}`} data-testid="page">
            <PageView
              doc={doc}
              page={page}
              overlay={overlay && ((size) => overlay(page, size))}
            />
          </div>
        )
      )}
    </Pages>
  );
}
