import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { ToolId } from './fileName';
import {
  inspectPdf,
  PdfOpenError,
  type PdfInfo,
  type PdfOpenErrorCode,
} from './openPdf';
import { openPdfjs } from './pdfjs';

export interface PdfFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  info: PdfInfo;
}

export interface ToolResult {
  name: string;
  bytes: Uint8Array;
  mime: 'application/pdf' | 'application/zip';
  notes?: string[];
}

export type Route = ToolId | 'home';

const TOOL_IDS: readonly string[] = [
  'sign',
  'watermark',
  'merge',
  'split',
  'redact',
];

const OPEN_ERRORS: Record<PdfOpenErrorCode, string> = {
  encrypted: '此 PDF 已加密',
  xfa: '不支援 XFA 表單',
  corrupt: '無法讀取此 PDF',
};

export interface Session {
  route: Route;
  files: PdfFile[];
  result: ToolResult | null;
  opening: boolean;
  error: string | null;
  openFiles(files: File[], append?: boolean): Promise<void>;
  setFiles(files: PdfFile[]): void;
  finish(result: ToolResult): void;
  continueWith(tool: ToolId, name: string): Promise<void>;
  setDirty(dirty: boolean): void;
  confirm(message: string): Promise<boolean>;
}

const SessionContext = createContext<Session | null>(null);

function readRoute(): Route {
  const id = window.location.hash.replace(/^#\/?/, '');
  return TOOL_IDS.includes(id) ? (id as ToolId) : 'home';
}

async function toPdfFile(name: string, bytes: Uint8Array): Promise<PdfFile> {
  const info = await inspectPdf(bytes);
  // pdf-lib tolerates some damage that the viewer cannot display.
  try {
    const doc = await openPdfjs(bytes);
    void doc.loadingTask.destroy();
  } catch {
    throw new PdfOpenError('corrupt');
  }
  return { id: crypto.randomUUID(), name, bytes, info };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState(readRoute);
  const [files, setFiles] = useState<PdfFile[]>([]);
  const [result, setResult] = useState<ToolResult | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<{
    message: string;
    answer(value: boolean): void;
  } | null>(null);
  const dirty = useRef(false);
  const routeRef = useRef(route);

  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = readRoute();
      if (next === routeRef.current) return;
      if (dirty.current && !window.confirm('尚未下載，確定離開？')) {
        window.history.replaceState(null, '', `#/${routeRef.current}`);
        return;
      }
      dirty.current = false;
      setFiles([]);
      setResult(null);
      setError(null);
      routeRef.current = next;
      setRoute(next);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, []);

  const openFiles = useCallback(async (picked: File[], append = false) => {
    if (!picked.length) return;
    const openedFor = routeRef.current;
    setOpening(true);
    setError(null);
    try {
      const opened: PdfFile[] = [];
      for (const file of picked) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        opened.push(await toPdfFile(file.name, bytes));
      }
      if (routeRef.current !== openedFor) return;
      setFiles((current) => (append ? [...current, ...opened] : opened));
      setResult(null);
    } catch (cause) {
      setError(
        OPEN_ERRORS[cause instanceof PdfOpenError ? cause.code : 'corrupt']
      );
    } finally {
      setOpening(false);
    }
  }, []);

  const finish = useCallback((value: ToolResult) => {
    dirty.current = true;
    setResult(value);
  }, []);

  const continueWith = useCallback(
    async (tool: ToolId, name: string) => {
      if (!result) return;
      setFiles([await toPdfFile(name, result.bytes)]);
      setResult(null);
      routeRef.current = tool;
      setRoute(tool);
      window.location.hash = `#/${tool}`;
    },
    [result]
  );

  const confirm = useCallback(
    (message: string) =>
      new Promise<boolean>((resolve) => {
        setQuestion({
          message,
          answer: (value) => {
            setQuestion(null);
            resolve(value);
          },
        });
      }),
    []
  );

  const value = useMemo<Session>(
    () => ({
      route,
      files,
      result,
      opening,
      error,
      openFiles,
      setFiles,
      finish,
      continueWith,
      setDirty,
      confirm,
    }),
    [
      route,
      files,
      result,
      opening,
      error,
      openFiles,
      finish,
      continueWith,
      setDirty,
      confirm,
    ]
  );

  return (
    <SessionContext.Provider value={value}>
      {children}
      {question && (
        <ConfirmDialog message={question.message} onAnswer={question.answer} />
      )}
    </SessionContext.Provider>
  );
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionProvider.');
  return session;
}
