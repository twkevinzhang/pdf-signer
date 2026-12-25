import styled from 'styled-components';
import { Theme } from '../styles/DesignSystem';
import { TOOLS } from './tools';

const Main = styled.main`
  min-height: 100dvh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 40px;
  padding: 40px 20px;

  h1 {
    margin: 0;
    font-size: clamp(36px, 7vw, 56px);
    letter-spacing: -0.02em;
  }
`;

const Grid = styled.nav`
  width: min(100%, 860px);
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;

  @media (max-width: 760px) {
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }

  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    aspect-ratio: 1 / 1.1;
    border: 1px solid ${Theme.colors.border};
    border-radius: ${Theme.radius.large};
    background: ${Theme.colors.surface};
    color: ${Theme.colors.text};
    font-size: 19px;
    font-weight: 650;
    text-decoration: none;
    transition: border-color 0.15s, box-shadow 0.15s;
  }

  a:hover {
    border-color: ${Theme.colors.primary};
    box-shadow: ${Theme.shadows.medium};
  }

  svg {
    color: ${Theme.colors.primary};
  }
`;

export function Home() {
  return (
    <Main>
      <h1>PDF 工具</h1>
      <Grid aria-label="工具">
        {TOOLS.map(({ id, name, Icon }) => (
          <a key={id} href={`#/${id}`}>
            <Icon size={44} strokeWidth={1.6} aria-hidden />
            {name}
          </a>
        ))}
      </Grid>
    </Main>
  );
}
