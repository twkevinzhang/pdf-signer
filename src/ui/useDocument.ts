import { useEffect, useState } from 'react';
import { openPdfjs, type PDFDocumentProxy } from '../core/pdfjs';

export function useDocument(
  bytes: Uint8Array | undefined
): PDFDocumentProxy | null {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  useEffect(() => {
    if (!bytes) return undefined;
    let current: PDFDocumentProxy | null = null;
    let stopped = false;
    void openPdfjs(bytes).then((opened) => {
      if (stopped) {
        void opened.loadingTask.destroy();
        return;
      }
      current = opened;
      setDoc(opened);
    });
    return () => {
      stopped = true;
      setDoc(null);
      void current?.loadingTask.destroy();
    };
  }, [bytes]);
  return doc;
}
