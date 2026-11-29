import { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../types';
import { LockGlyph } from '../../kit';
import { mulberry32, randomSeed } from '../../lib/rng';
import {
  applyAction,
  blockCount,
  canShift,
  createGame,
  fillRemaining,
  immovableCell,
  isCenter,
} from './core/rules';
import { chooseAiAction } from './core/ai';
import type { Action, Block, GameState, Line, Tone } from './core/types';
import { MAX_PLAYERS, SIZE } from './core/types';
import './overflow.css';

interface Ghost {
  key: number;
  x: number;
  y: number;
  tone: Tone;
}

const CELLS = Array.from({ length: SIZE * SIZE }, (_, i) => ({
  x: i % SIZE,
  y: Math.floor(i / SIZE),
}));

function toneOf(state: GameState, owner: number): Tone {
  return state.seats[owner]?.tone ?? 'p1';
}

function cellFromPointer(event: React.PointerEvent<HTMLDivElement>): { x: number; y: number } | null {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * SIZE);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * SIZE);
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return null;
  return { x, y };
}

export default function OverflowGame({ api }: GameProps) {
  const [screen, setScreen] = useState<'config' | 'game'>('config');
  const [playerCount, setPlayerCount] = useState(2);
  const [aiOpponents, setAiOpponents] = useState(true);
  const [state, setState] = useState<GameState | null>(null);
  const [pendingPlace, setPendingPlace] = useState(false);
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [hoverLine, setHoverLine] = useState<{ line: Line; index: number } | null>(null);

  const stateRef = useRef<GameState | null>(null);
  const rngRef = useRef(mulberry32(randomSeed()));

  const dispatch = (action: Action): boolean => {
    const current = stateRef.current;
    if (!current) return false;
    const result = applyAction(current, action);
    if (!result.ok) {
      api.toast(result.reason ?? '这一步不行', 'warn');
      return false;
    }
    stateRef.current = result.state;
    setState(result.state);
    if (result.removed) {
      const ghost: Ghost = {
        key: Date.now() + Math.random(),
        x: result.removed.x,
        y: result.removed.y,
        tone: toneOf(result.state, result.removed.block.owner),
      };
      setGhosts((list) => [...list, ghost]);
      window.setTimeout(() => setGhosts((list) => list.filter((g) => g.key !== ghost.key)), 460);
    }
    return true;
  };

  const start = () => {
    const aiSeats = Array.from({ length: MAX_PLAYERS }, (_, i) => i > 0 && aiOpponents);
    const game = createGame(playerCount, aiSeats, 0);
    stateRef.current = game;
    setState(game);
    setPendingPlace(false);
    setGhosts([]);
    setHoverLine(null);
    setScreen('game');
  };

  // 电脑回合
  useEffect(() => {
    if (!state || state.phase === 'over') return;
    const seat = state.seats[state.current];
    if (!seat.isAI) return;
    const timer = window.setTimeout(() => {
      const current = stateRef.current;
      if (!current || current.phase === 'over' || !current.seats[current.current].isAI) return;
      const action = chooseAiAction(current, rngRef.current);
      if (action) dispatch(action);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [state]);

  const canPlay = Boolean(state && state.phase === 'play');
  const seat = state ? state.seats[state.current] : undefined;
  const humanTurn = Boolean(state && !seat?.isAI && state.phase !== 'over');
  const myBlocks = state ? blockCount(state, 0) : 0;
  const myImmovableOnBoard = state ? immovableCell(state, 0) : null;

  /* ============================ 配置界面 ============================ */

  if (screen === 'config' || !state) {
    return (
      <div className="of-config">
        <div className="panel">
          <h2>溢出！</h2>
          <p className="muted">
            7×7 的格子挤满方块，轮流推走一行或一列。被挤出边界的方块消失，推空的地方补上灰色。
            把自己的方块全部弄丢的人出局，最后剩下的人获胜。
          </p>

          <h3>人数</h3>
          <div className="of-choice">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`btn btn-small ${playerCount === n ? 'btn-primary' : ''}`}
                onClick={() => setPlayerCount(n)}
              >
                {n} 人
              </button>
            ))}
          </div>

          <h3>对手</h3>
          <div className="of-choice">
            <button
              type="button"
              className={`btn btn-small ${aiOpponents ? 'btn-primary' : ''}`}
              onClick={() => setAiOpponents(true)}
            >
              电脑
            </button>
            <button
              type="button"
              className={`btn btn-small ${!aiOpponents ? 'btn-primary' : ''}`}
              onClick={() => setAiOpponents(false)}
            >
              同屏真人
            </button>
          </div>

          <div className="of-choice of-choice-start">
            <button type="button" className="btn btn-primary btn-large" onClick={start}>
              开始
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ============================ 对局界面 ============================ */

  const blocks: Array<{ block: Block; x: number; y: number }> = [];
  state.cells.forEach((cell, i) => {
    if (cell) blocks.push({ block: cell, x: i % SIZE, y: Math.floor(i / SIZE) });
  });

  const highlight = hoverLine
    ? hoverLine.line === 'row'
      ? { left: 0, right: 0, top: `${(hoverLine.index / SIZE) * 100}%`, height: `${100 / SIZE}%` }
      : { top: 0, bottom: 0, left: `${(hoverLine.index / SIZE) * 100}%`, width: `${100 / SIZE}%` }
    : null;

  const handleBoardPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!state || !humanTurn) return;
    const cell = cellFromPointer(event);
    if (!cell) return;
    if (state.phase === 'setup') {
      if (state.cells[cell.y * SIZE + cell.x] === null && !isCenter(cell.x, cell.y)) {
        dispatch({ type: 'placeBlock', x: cell.x, y: cell.y });
      }
      return;
    }
    if (pendingPlace) {
      if (dispatch({ type: 'placeImmovable', x: cell.x, y: cell.y })) setPendingPlace(false);
    }
  };

  const arrow = (line: Line, index: number, dir: -1 | 1) => {
    const status = canShift(state, line, index, dir);
    const glyph = line === 'row' ? (dir === -1 ? '←' : '→') : dir === -1 ? '↑' : '↓';
    const label = `${line === 'row' ? '第 ' + (index + 1) + ' 行' : '第 ' + (index + 1) + ' 列'}${
      dir === -1 ? (line === 'row' ? '向左' : '向上') : line === 'row' ? '向右' : '向下'
    }推一格`;
    return (
      <button
        key={`${line}-${index}-${dir}`}
        type="button"
        className="of-arrow"
        disabled={!status.ok || !humanTurn}
        title={status.ok ? label : status.reason}
        onClick={() => dispatch({ type: 'shift', line, index, dir })}
        onPointerEnter={() => setHoverLine({ line, index })}
        onPointerLeave={() => setHoverLine(null)}
      >
        {glyph}
      </button>
    );
  };

  return (
    <div className="of-game">
      <div className="of-stage">
        <div className="of-gutter is-horizontal" style={{ gridArea: '1 / 2' }}>
          {Array.from({ length: SIZE }, (_, c) => arrow('col', c, -1))}
        </div>
        <div className="of-gutter is-vertical" style={{ gridArea: '2 / 1' }}>
          {Array.from({ length: SIZE }, (_, r) => arrow('row', r, -1))}
        </div>

        <div
          className={`of-board ${pendingPlace ? 'is-placing' : ''}`}
          style={{ gridArea: '2 / 2' }}
          onPointerDown={handleBoardPointerDown}
        >
          <div className="of-cells">
            {CELLS.map(({ x, y }) => {
              const cell = state.cells[y * SIZE + x];
              const placeable = pendingPlace && cell === null;
              return (
                <div
                  key={`${x}-${y}`}
                  className={`of-cell ${cell ? '' : 'is-gray'} ${placeable ? 'is-target' : ''}`}
                />
              );
            })}
          </div>

          {blocks.map(({ block, x, y }) => (
            <div
              key={block.id}
              className={`of-block of-tone-${toneOf(state, block.owner)} ${block.kind === 'immovable' ? 'is-immovable' : ''}`}
              style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}
            >
              <span className="of-face">
                {block.kind === 'immovable' ? <LockGlyph /> : null}
              </span>
            </div>
          ))}

          {ghosts.map((g) => (
            <div
              key={g.key}
              className={`of-ghost of-tone-${g.tone}`}
              style={{ transform: `translate(${g.x * 100}%, ${g.y * 100}%)` }}
            >
              <span />
            </div>
          ))}

          {highlight ? <div className="of-line-highlight" style={highlight} /> : null}
        </div>

        <div className="of-gutter is-vertical" style={{ gridArea: '2 / 3' }}>
          {Array.from({ length: SIZE }, (_, r) => arrow('row', r, 1))}
        </div>
        <div className="of-gutter is-horizontal" style={{ gridArea: '3 / 2' }}>
          {Array.from({ length: SIZE }, (_, c) => arrow('col', c, 1))}
        </div>
      </div>

      <aside className="of-panel">
        <div className={`of-turn ${humanTurn ? 'is-me' : ''}`}>
          <span>
            {state.phase === 'setup'
              ? '布置阶段'
              : state.phase === 'over'
                ? '对局结束'
                : seat?.isAI
                  ? `${seat.name} 思考中…`
                  : `${seat?.name} 的回合`}
          </span>
          <span className="of-turn-sub">第 {state.turn} 手</span>
        </div>

        <ul className="of-seats">
          {state.seats.map((s) => {
            const count = blockCount(state, s.id);
            const onBoard = immovableCell(state, s.id) !== null;
            return (
              <li
                key={s.id}
                className={`of-seat of-tone-${s.tone} ${state.current === s.id && state.phase !== 'over' ? 'is-current' : ''} ${s.alive ? '' : 'is-out'}`}
              >
                <span className="of-dot" />
                <span className="of-seat-name">{s.name}</span>
                <span className="of-seat-count">{count} 块</span>
                <span className="of-seat-immo">
                  <LockGlyph />
                  {s.inHand ? '手中' : onBoard ? '场上' : '—'}
                </span>
                {s.alive ? null : <span className="of-out">出局</span>}
              </li>
            );
          })}
        </ul>

        <div className="of-actions">
          <button
            type="button"
            className="btn btn-small"
            disabled={!humanTurn || !canPlay || !state.seats[0].inHand}
            onClick={() => setPendingPlace((v) => !v)}
          >
            {pendingPlace ? '取消放置' : '放下无法推动的方块'}
          </button>
          <button
            type="button"
            className="btn btn-small"
            disabled={!humanTurn || !canPlay || myImmovableOnBoard === null}
            onClick={() => dispatch({ type: 'takeImmovable' })}
          >
            收回方块
          </button>
          {state.phase === 'setup' ? (
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                const filled = fillRemaining(stateRef.current ?? state, rngRef.current);
                stateRef.current = filled;
                setState(filled);
              }}
            >
              随机填完
            </button>
          ) : null}
        </div>

        <p className="of-hint">
          {state.phase === 'setup'
            ? humanTurn
              ? '点灰色格子放下你的方块（中央不能放）。'
              : '等其他人放完。'
            : pendingPlace
              ? '点一块灰色格子放下方块；它会锁住那行那列。'
              : state.phase === 'over'
                ? '这一局结束了。'
                : `点棋盘四周的箭头，把那行/那列朝箭头方向推一格。你还有 ${myBlocks} 块方块在场。`}
        </p>

        <div className="of-log">
          {state.log.slice(0, 5).map((line, i) => (
            <p key={`${line}-${i}`}>{line}</p>
          ))}
        </div>

        {state.phase === 'over' ? (
          <div className="of-result">
            <h3>
              {state.winner === null
                ? '平局'
                : state.winner === 0
                  ? '你赢了'
                  : `${state.seats[state.winner].name} 赢了`}
            </h3>
            <div className="of-result-actions">
              <button type="button" className="btn btn-primary btn-small" onClick={start}>
                再来一局
              </button>
              <button type="button" className="btn btn-small" onClick={() => setScreen('config')}>
                换设置
              </button>
              <button type="button" className="btn btn-small" onClick={() => api.exit()}>
                回大厅
              </button>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
