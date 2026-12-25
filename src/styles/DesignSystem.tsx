import styled, { createGlobalStyle, css, keyframes } from 'styled-components';

export const Theme = {
  colors: {
    background: '#F5F5F7',
    surface: '#FFFFFF',
    primary: '#0071E3',
    text: '#1D1D1F',
    muted: '#6E6E73',
    secondary: '#86868B',
    border: '#D2D2D7',
    danger: '#FF3B30',
    success: '#34C759',
  },
  radius: {
    small: '8px',
    medium: '12px',
    large: '20px',
  },
  shadows: {
    soft: '0 4px 12px rgba(0, 0, 0, 0.05)',
    medium: '0 8px 24px rgba(0, 0, 0, 0.1)',
  },
};

export const GlobalStyle = createGlobalStyle`
  body {
    margin: 0;
    background: ${Theme.colors.background};
    color: ${Theme.colors.text};
    font-family: -apple-system, BlinkMacSystemFont, 'PingFang TC',
      'Microsoft JhengHei', 'Noto Sans TC', 'Segoe UI', sans-serif;
  }

  :focus-visible {
    outline: 3px solid rgba(0, 113, 227, 0.45);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`;

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

export const spinning = css`
  animation: ${spin} 1s linear infinite;
`;

export const Screen = styled.div`
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
`;

export const Button = styled.button.attrs({ type: 'button' })<{
  $primary?: boolean;
}>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid
    ${(props) => (props.$primary ? 'transparent' : Theme.colors.border)};
  border-radius: ${Theme.radius.medium};
  background: ${(props) =>
    props.$primary ? Theme.colors.primary : Theme.colors.surface};
  color: ${(props) => (props.$primary ? '#fff' : Theme.colors.text)};
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;

  &:hover:not(:disabled) {
    filter: brightness(0.96);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  &[aria-pressed='true'],
  &[aria-checked='true'] {
    border-color: ${Theme.colors.primary};
    color: ${Theme.colors.primary};
  }
`;

export const Input = styled.input`
  min-height: 44px;
  box-sizing: border-box;
  padding: 0 12px;
  border: 1px solid ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  background: ${Theme.colors.surface};
  color: inherit;
  font: inherit;
  font-size: 16px;
`;

export const Alert = styled.div`
  padding: 12px 16px;
  border-radius: ${Theme.radius.medium};
  background: #fff1f0;
  color: #9e1c16;
  font-size: 15px;
  font-weight: 600;

  &[role='status'] {
    background: #fff6e0;
    color: #6f4a00;
  }
`;

export const IconButton = styled.button.attrs({ type: 'button' })`
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: ${Theme.radius.small};
  background: none;
  color: inherit;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${Theme.colors.background};
  }

  &:disabled {
    opacity: 0.3;
    cursor: default;
  }

  &[aria-pressed='true'] {
    background: rgba(0, 113, 227, 0.12);
    color: ${Theme.colors.primary};
  }
`;

export const Select = styled.select`
  min-height: 44px;
  box-sizing: border-box;
  min-width: 0;
  padding: 0 12px;
  border: 1px solid ${Theme.colors.border};
  border-radius: ${Theme.radius.medium};
  background: ${Theme.colors.surface};
  color: inherit;
  font: inherit;
  font-size: 16px;
`;

export const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;

  > label,
  > h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 650;
  }
`;

export const Row = styled.div`
  display: flex;
  gap: 8px;

  > input,
  > select {
    flex: 1;
    min-width: 0;
  }
`;
