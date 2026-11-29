import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, LazyExoticComponent } from 'react';
import type { GameApi, GameEntry, GameProps } from '../games/types';
import { BackGlyph, DoveGlyph, RulesGlyph } from '../kit';
import { GameErrorBoundary } from './GameErrorBoundary';
import { goLobby } from './router';
import { createGameStorage, rememberGame } from './storage';
import { ThemeToggle, useTheme } from './theme';
import { toast } from './toasts';

/** 同一款游戏只创建一次 lazy 组件，避免每次渲染都重新挂载。 */
const lazyCache = new Map<string, LazyExoticComponent<ComponentType<GameProps>>>();

function gameComponent(entry: GameEntry): LazyExoticComponent<ComponentType<GameProps>> {
  let cached = lazyCache.get(entry.id);
  if (!cached) {
    cached = lazy(entry.load);
    lazyCache.set(entry.id, cached);
  }
  return cached;
}

function RulesDialog({ entry, onClose }: { entry: GameEntry; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const Rules = entry.Rules;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  if (!Rules) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`${entry.meta.title} 规则`}
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="modal-head">
          <RulesGlyph />
          <h2>规则 · {entry.meta.title}</h2>
          <button type="button" className="btn btn-small btn-ghost modal-close" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="modal-body prose">
          <Rules />
        </div>
      </div>
    </div>
  );
}

function GameLoading() {
  return (
    <div className="game-loading">
      <DoveGlyph owner={0} className="pulse" />
      <span>正在装载游戏…</span>
    </div>
  );
}

export function GameView({ entry }: { entry: GameEntry }) {
  const { theme } = useTheme();
  const [rulesOpen, setRulesOpen] = useState(false);

  const storage = useMemo(() => createGameStorage(entry.id), [entry.id]);

  const api = useMemo<GameApi>(
    () => ({
      id: entry.id,
      exit: goLobby,
      openRules: () => setRulesOpen(true),
      toast,
      storage,
      theme,
    }),
    [entry.id, storage, theme],
  );

  useEffect(() => {
    rememberGame(entry.id);
    document.title = `${entry.meta.title} · 斑鸠游戏集合`;
  }, [entry.id, entry.meta.title]);

  const Game = gameComponent(entry);

  return (
    <div className="game-shell">
      <header className="game-bar">
        <button type="button" className="btn btn-small btn-ghost" onClick={goLobby}>
          <BackGlyph />
          大厅
        </button>
        <div className="game-bar-title">
          <h1>{entry.meta.title}</h1>
          <span className="sub">{entry.meta.tagline}</span>
        </div>
        <div className="game-bar-actions">
          {entry.Rules ? (
            <button type="button" className="btn btn-small" onClick={() => setRulesOpen(true)}>
              <RulesGlyph />
              规则
            </button>
          ) : null}
          <ThemeToggle />
        </div>
      </header>

      <main className="game-body">
        <GameErrorBoundary gameTitle={entry.meta.title} onExit={goLobby}>
          <Suspense fallback={<GameLoading />}>
            <Game api={api} />
          </Suspense>
        </GameErrorBoundary>
      </main>

      {rulesOpen ? <RulesDialog entry={entry} onClose={() => setRulesOpen(false)} /> : null}
    </div>
  );
}
