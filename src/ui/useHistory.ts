import { useCallback, useState } from 'react';

export interface History<T> {
  value: T;
  set(next: T): void;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useHistory<T>(initial: T): History<T> {
  const [state, setState] = useState({
    past: [] as T[],
    value: initial,
    future: [] as T[],
  });
  const set = useCallback(
    (value: T) =>
      setState((now) => ({
        past: [...now.past, now.value],
        value,
        future: [],
      })),
    []
  );
  const undo = useCallback(
    () =>
      setState((now) =>
        now.past.length
          ? {
              past: now.past.slice(0, -1),
              value: now.past[now.past.length - 1],
              future: [now.value, ...now.future],
            }
          : now
      ),
    []
  );
  const redo = useCallback(
    () =>
      setState((now) =>
        now.future.length
          ? {
              past: [...now.past, now.value],
              value: now.future[0],
              future: now.future.slice(1),
            }
          : now
      ),
    []
  );
  return {
    value: state.value,
    set,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
