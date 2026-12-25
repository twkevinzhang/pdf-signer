import { Redo2, Undo2 } from 'lucide-react';
import { IconButton } from '../styles/DesignSystem';
import type { History } from './useHistory';

export function HistoryButtons({
  history,
  disabled = false,
}: {
  history: History<unknown>;
  disabled?: boolean;
}) {
  return (
    <>
      <IconButton
        aria-label="復原"
        disabled={disabled || !history.canUndo}
        onClick={history.undo}
      >
        <Undo2 size={20} />
      </IconButton>
      <IconButton
        aria-label="重做"
        disabled={disabled || !history.canRedo}
        onClick={history.redo}
      >
        <Redo2 size={20} />
      </IconButton>
    </>
  );
}
