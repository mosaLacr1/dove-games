import { useEffect } from 'react';
import type { GlyphComponent } from '../games/types';
import { findGame, lobbyGames } from '../games/registry';
import { ClockGlyph, DoveGlyph, PlayGlyph, PlusGlyph, TitleDoveArt, UsersGlyph } from '../kit';
import { lastGameId } from './storage';
import { ThemeToggle } from './theme';

function GameCard({ id, title, tagline, inspiredBy, players, minutes, tags, tone, status, Art }: {
  id: string;
  title: string;
  tagline: string;
  inspiredBy?: string;
  players: string;
  minutes: number;
  tags: string[];
  tone: string;
  status: 'ready' | 'wip';
  Art: GlyphComponent;
}) {
  return (
    <a className={`game-card tone-${tone}`} href={`#/g/${encodeURIComponent(id)}`}>
      <span className="game-card-art">
        <Art />
      </span>
      <span className="game-card-body">
        <span className="game-card-head">
          <h3>{title}</h3>
          {status === 'wip' ? <span className="badge">开发中</span> : null}
          <span className="game-card-cta" aria-hidden="true">
            <PlayGlyph />
          </span>
        </span>
        <span className="game-card-tagline">{tagline}</span>
        {inspiredBy ? (
          <span className="game-card-inspired">受 {inspiredBy} 的启发</span>
        ) : null}
        <span className="game-card-meta">
          <span className="chip">
            <UsersGlyph />
            {players}
          </span>
          <span className="chip">
            <ClockGlyph />
            {minutes} 分钟
          </span>
          {tags.slice(0, 2).map((tag) => (
            <span key={tag} className="chip chip-tag">
              {tag}
            </span>
          ))}
        </span>
      </span>
    </a>
  );
}

export function Lobby() {
  useEffect(() => {
    document.title = '斑鸠游戏集合';
  }, []);

  const lastId = lastGameId();
  const last = lastId ? findGame(lastId) : undefined;

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <DoveGlyph owner={0} />
          </span>
          <span className="brand-text">
            <span className="brand-title">斑鸠游戏集合</span>
            <span className="brand-sub">dove games</span>
          </span>
        </div>
        <div className="topbar-right">
          <ThemeToggle />
        </div>
      </header>

      <main className="lobby">
        <section className="hero">
          <div className="hero-copy">
            <p className="hero-kicker">collection · 小游戏合集</p>
            <h1>挑一局，坐下玩。</h1>
            <p className="hero-desc">
              每款游戏都独立成模块：大厅只负责挑，规则和玩法都在游戏自己那一格里。一局几分钟到十几分钟，
              随时可以回到这里换一款。
            </p>
            {last ? (
              <a className="hero-resume" href={`#/g/${encodeURIComponent(last.id)}`}>
                <PlayGlyph />
                继续上次：{last.meta.title}
              </a>
            ) : null}
          </div>
          <div className="hero-art" aria-hidden="true">
            <TitleDoveArt />
          </div>
        </section>

        <div className="section-head">
          <h2>全部游戏</h2>
          <span className="count">{lobbyGames.length} 款</span>
        </div>

        {lobbyGames.length === 0 ? (
          <div className="panel empty-panel">
            <p>还没有游戏。往 <code>src/games/</code> 里放一个目录，大厅会自动多出一张卡片。</p>
          </div>
        ) : (
          <div className="game-grid">
            {lobbyGames.map((entry) => (
              <GameCard
                key={entry.id}
                id={entry.id}
                title={entry.meta.title}
                tagline={entry.meta.tagline}
                inspiredBy={entry.meta.inspiredBy}
                players={entry.meta.players}
                minutes={entry.meta.minutes}
                tags={entry.meta.tags}
                tone={entry.meta.tone ?? 'p1'}
                status={entry.meta.status}
                Art={entry.meta.art}
              />
            ))}
            {import.meta.env.DEV ? (
              <div className="slot-card">
                <PlusGlyph />
                <span>下一款游戏放这里</span>
                <span>
                  新建 <code>src/games/你的游戏/</code>
                </span>
              </div>
            ) : null}
          </div>
        )}

        <footer className="lobby-foot">
          <span>模块化外壳 v0.1</span>
          <span className="dot" />
          <span>新增游戏只需一个目录</span>
          <span className="dot" />
          <span>规则见 docs/ADDING_A_GAME.md</span>
        </footer>
      </main>
    </>
  );
}
