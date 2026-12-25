import { useEffect, useRef, useState, type ReactNode } from 'react';
import styled from 'styled-components';
import { renderPage, type PDFDocumentProxy } from '../core/pdfjs';
import { Theme } from '../styles/DesignSystem';

export interface ViewSize {
  width: number;
  height: number;
  /** Visible page size in PDF points. */
  widthPt: number;
  heightPt: number;
}

const Sheet = styled.div`
  position: relative;
  width: 100%;
  background: white;
  box-shadow: ${Theme.shadows.soft};

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
`;

/** Renders a page while it is near the viewport and frees it afterwards. */
export function PageView({
  doc,
  page,
  overlay,
  quality = 1,
}: {
  doc: PDFDocumentProxy;
  page: number;
  overlay?: (size: ViewSize) => ReactNode;
  quality?: number;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState({ widthPt: 595, heightPt: 842 });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [near, setNear] = useState(false);

  useEffect(() => {
    let stopped = false;
    doc.getPage(page).then(
      (proxy) => {
        if (stopped) return;
        const { width, height } = proxy.getViewport({ scale: 1 });
        setPageSize({ widthPt: width, heightPt: height });
      },
      () => undefined // the document was closed
    );
    return () => {
      stopped = true;
    };
  }, [doc, page]);

  useEffect(() => {
    const node = sheet.current!;
    const visible = new IntersectionObserver(
      ([entry]) => setNear(entry.isIntersecting),
      { rootMargin: '400px' }
    );
    const resized = new ResizeObserver(() =>
      setSize({ width: node.clientWidth, height: node.clientHeight })
    );
    visible.observe(node);
    resized.observe(node);
    return () => {
      visible.disconnect();
      resized.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!near || !size.width) return undefined;
    const controller = new AbortController();
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * quality;
    renderPage(doc, page, { width: size.width * ratio }, controller.signal).then(
      (canvas) => {
        if (!controller.signal.aborted) holder.current?.replaceChildren(canvas);
      },
      (error) => {
        if (!controller.signal.aborted) console.error(error);
      }
    );
    return () => controller.abort();
  }, [doc, page, near, size.width, quality]);

  useEffect(() => {
    if (!near) holder.current?.replaceChildren();
  }, [near]);

  return (
    <Sheet
      ref={sheet}
      style={{ aspectRatio: `${pageSize.widthPt} / ${pageSize.heightPt}` }}
    >
      <div ref={holder} style={{ height: '100%' }} />
      {overlay && size.width > 0 && (
        <Overlay>{overlay({ ...size, ...pageSize })}</Overlay>
      )}
    </Sheet>
  );
}
