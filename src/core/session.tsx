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
  // An undownloaded result that another tool is now working on.
  const carried = useRef(false);
  const routeRef = useRef(route);
  // Counts the tools opened so far. Work started in an earlier one is stale.
  const [visit, setVisit] = useState(0);
  const visitRef = useRef(0);
  const questionRef = useRef<((value: boolean) => void) | null>(null);

  const enter = useCallback((next: Route) => {
    questionRef.current?.(false);
    visitRef.current += 1;
    setVisit(visitRef.current);
    routeRef.current = next;
    setRoute(next);
  }, []);

  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = readRoute();
      if (next === routeRef.current) return;
      const unsaved = dirty.current || carried.current;
      if (unsaved && !window.confirm('尚未下載，確定離開？')) {
        window.history.replaceState(null, '', `#/${routeRef.current}`);
        return;
      }
      dirty.current = false;
      carried.current = false;
      setFiles([]);
      setResult(null);
      setError(null);
      enter(next);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty.current || carried.current) event.preventDefault();
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [enter]);

  const openFiles = useCallback(async (picked: File[], append = false) => {
    if (!picked.length) return;
    const openedFor = visitRef.current;
    setOpening(true);
    setError(null);
    try {
      const opened: PdfFile[] = [];
      for (const file of picked) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        opened.push(await toPdfFile(file.name, bytes));
      }
      if (visitRef.current !== openedFor) return;
      setFiles((current) => (append ? [...current, ...opened] : opened));
      setResult(null);
    } catch (cause) {
      if (visitRef.current !== openedFor) return;
      setError(
        OPEN_ERRORS[cause instanceof PdfOpenError ? cause.code : 'corrupt']
      );
    } finally {
      setOpening(false);
    }
  }, []);

  const finish = useCallback(
    (value: ToolResult) => {
      if (visitRef.current !== visit) return;
      dirty.current = true;
      carried.current = false;
      setResult(value);
    },
    [visit]
  );

  const continueWith = useCallback(
    async (tool: ToolId, name: string) => {
      if (!result) return;
      const file = await toPdfFile(name, result.bytes);
      if (visitRef.current !== visit) return;
      carried.current = dirty.current;
      setFiles([file]);
      setResult(null);
      enter(tool);
      window.location.hash = `#/${tool}`;
    },
    [result, visit, enter]
  );

  const confirm = useCallback(
    (message: string) =>
      new Promise<boolean>((resolve) => {
        if (visitRef.current !== visit) {
          resolve(false);
          return;
        }
        const answer = (value: boolean) => {
          questionRef.current = null;
          setQuestion(null);
          resolve(value);
        };
        questionRef.current = answer;
        setQuestion({ message, answer });
      }),
    [visit]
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
