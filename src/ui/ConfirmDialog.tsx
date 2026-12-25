import { useEffect, useRef } from 'react';
import styled from 'styled-components';
import { Button, Theme } from '../styles/DesignSystem';

const Box = styled.dialog`
  width: min(400px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 24px;
  border: 0;
  border-radius: ${Theme.radius.large};
  box-shadow: ${Theme.shadows.medium};
  color: ${Theme.colors.text};

  &::backdrop {
    background: rgba(0, 0, 0, 0.35);
  }

  p {
    margin: 0 0 24px;
    font-size: 17px;
    line-height: 1.5;
  }

  div {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
`;

export function ConfirmDialog({
  message,
  onAnswer,
}: {
  message: string;
  onAnswer(value: boolean): void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <Box
      ref={ref}
      aria-label={message}
      onCancel={(event) => {
        event.preventDefault();
        onAnswer(false);
      }}
    >
      <p>{message}</p>
      <div>
        <Button onClick={() => onAnswer(false)}>取消</Button>
        <Button $primary onClick={() => onAnswer(true)}>
          繼續
        </Button>
      </div>
    </Box>
  );
}
