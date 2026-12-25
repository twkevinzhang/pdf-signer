import styled from 'styled-components';
import { Theme } from '../../styles/DesignSystem';

export interface Match {
  id: string;
  page: number;
  text: string;
  checked: boolean;
}

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  h3 {
    margin: 8px 0 0;
    color: ${Theme.colors.muted};
    font-size: 13px;
    font-weight: 600;
  }
`;

const Item = styled.div`
  display: flex;
  align-items: center;

  input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0 4px 0 0;
    accent-color: ${Theme.colors.primary};
  }

  button {
    flex: 1;
    min-width: 0;
    min-height: 40px;
    padding: 0 8px;
    border: 0;
    border-radius: ${Theme.radius.small};
    background: none;
    color: inherit;
    font: inherit;
    font-size: 15px;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      background: ${Theme.colors.background};
    }
  }
`;

export function MatchList({
  matches,
  onToggle,
  onShow,
}: {
  matches: Match[];
  onToggle(id: string): void;
  onShow(match: Match): void;
}) {
  const pages = [...new Set(matches.map(({ page }) => page))].sort(
    (a, b) => a - b
  );
  return (
    <List data-testid="matches">
      {pages.map((page) => (
        <section key={page}>
          <h3>第 {page} 頁</h3>
          {matches
            .filter((match) => match.page === page)
            .map((match) => (
              <Item key={match.id}>
                <input
                  type="checkbox"
                  aria-label={match.text}
                  checked={match.checked}
                  onChange={() => onToggle(match.id)}
                />
                <button type="button" onClick={() => onShow(match)}>
                  {match.text}
                </button>
              </Item>
            ))}
        </section>
      ))}
    </List>
  );
}
