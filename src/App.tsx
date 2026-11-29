import { useEffect } from 'react';
import { findGame } from './games/registry';
import { GameView } from './shell/GameView';
import { Lobby } from './shell/Lobby';
import { ThemeProvider } from './shell/theme';
import { Toaster } from './shell/toasts';
import { goLobby, useRoute } from './shell/router';

function MissingGame({ id }: { id: string }) {
  useEffect(() => {
    document.title = '找不到游戏 · 斑鸠游戏集合';
  }, []);

  return (
    <div className="game-shell">
      <header className="game-bar">
        <button type="button" className="btn btn-small btn-ghost" onClick={goLobby}>
          大厅
        </button>
        <div className="game-bar-title">
          <h1>找不到这款游戏</h1>
        </div>
      </header>
      <main className="game-body">
        <div className="panel error-panel">
          <h2>没有 id 为「{id}」的游戏</h2>
          <p>
            可能链接过期了，或者这个模块已经被移除。大厅里还有别的可玩。
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary btn-small" onClick={goLobby}>
              回大厅
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const route = useRoute();

  return (
    <ThemeProvider>
      {route.name === 'lobby' ? <Lobby /> : null}
      {route.name === 'game' ? <GameRoute id={route.id} /> : null}
      <Toaster />
    </ThemeProvider>
  );
}

function GameRoute({ id }: { id: string }) {
  const entry = findGame(id);
  if (!entry) return <MissingGame id={id} />;
  return <GameView entry={entry} />;
}
