import { lazy, Suspense, type ComponentType } from 'react';
import type { ToolId } from './core/fileName';
import { SessionProvider, useSession } from './core/session';
import { GlobalStyle, Screen } from './styles/DesignSystem';
import { DropZone } from './ui/DropZone';
import { Header } from './ui/Header';
import { Home } from './ui/Home';
import { PlaceholderTool } from './ui/PlaceholderTool';
import { ResultScreen } from './ui/ResultScreen';
import { toolName } from './ui/tools';

const PAGES: Partial<Record<ToolId, ComponentType>> = {
  sign: lazy(() => import('./tools/sign/SignTool')),
  watermark: lazy(() => import('./tools/watermark/WatermarkTool')),
  redact: lazy(() => import('./tools/redact/RedactTool')),
};

function CurrentScreen() {
  const { route, files, result } = useSession();
  if (route === 'home') return <Home />;
  if (result)
    return (
      <Screen>
        <ResultScreen tool={route} result={result} />
      </Screen>
    );
  if (!files.length)
    return (
      <Screen>
        <Header title={toolName(route)} />
        <DropZone key={route} multiple={route === 'merge'} />
      </Screen>
    );
  const Tool = PAGES[route];
  return (
    <Suspense fallback={null}>
      {Tool ? (
        <Tool key={route} />
      ) : (
        <PlaceholderTool key={route} tool={route} />
      )}
    </Suspense>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <GlobalStyle />
      <CurrentScreen />
    </SessionProvider>
  );
}
