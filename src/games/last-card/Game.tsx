import { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../types';
import { mulberry32, randomSeed } from '../../lib/rng';
import {
  ClockGlyph,
  DrawGlyph,
  LastCardGlyph,
  ReverseGlyph,
  SkipGlyph,
  WildGlyph,
} from '../../kit';
import { chooseAiAction } from './core/ai';
import { COLOR_NAMES, COLORS, describeCard, handPoints } from './core/deck';
import {
  CALL_WINDOW_MS,
  MATCH_TARGET,
  MAX_PLAYERS,
  MIN_PLAYERS,
  applyAction,
  catchableSeats,
  createGame,
  directionLabel,
  playableCards,
  topCard,
} from './core/rules';
import type { Action, Card, CardColor, GameState } from './core/types';
import './last-card.css';

interface Setup {
  playerCount: number;
  /** 0 = 单局，500 = 整场 */
  targetScore: number;
  stackDraw: boolean;
}

const DEFAULT_SETUP: Setup = { playerCount: 4, targetScore: 0, stackDraw: false };
const SETUP_KEY = 'setup.v1';

const COLOR_ORDER: Record<CardColor, number> = { red: 0, yellow: 1, green: 2, blue: 3 };
const KIND_ORDER: Record<Card['kind'], number> = {
  number: 0,
  skip: 1,
  reverse: 2,
  draw2: 3,
  wild: 4,
  wild4: 5,
};

function readSetup(api: GameProps['api']): Setup {
  const raw = api.storage.load<Partial<Setup>>(SETUP_KEY, {});
  const count = Number(raw.playerCount);
  return {
    playerCount: Number.isFinite(count)
      ? Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.round(count)))
      : DEFAULT_SETUP.playerCount,
    targetScore: raw.targetScore === MATCH_TARGET ? MATCH_TARGET : 0,
    stackDraw: raw.stackDraw === true,
  };
}

function cornerLabel(card: Card): string {
  switch (card.kind) {
    case 'number':
      return String(card.value ?? '');
    case 'skip':
      return '禁';
    case 'reverse':
      return '反';
    case 'draw2':
      return '+2';
    case 'wild':
      return '变';
    default:
      return '+4';
  }
}

function CardBody({ card }: { card: Card }) {
  return (
    <>
      <span className="lc-card-corner">{cornerLabel(card)}</span>
      <span className="lc-card-center">
        {card.kind === 'number' ? <span className="lc-num">{card.value}</span> : null}
        {card.kind === 'skip' ? <SkipGlyph /> : null}
        {card.kind === 'reverse' ? <ReverseGlyph /> : null}
        {card.kind === 'draw2' || card.kind === 'wild4' ? (
          <span className="lc-draw">
            <DrawGlyph />
            <b>{card.kind === 'draw2' ? '+2' : '+4'}</b>
          </span>
        ) : null}
        {card.kind === 'wild' ? <WildGlyph /> : null}
      </span>
      <span className="lc-card-corner is-flipped">{cornerLabel(card)}</span>
    </>
  );
}

function CardView({
  card,
  size = 'md',
  dim,
  hint,
  label,
  onClick,
}: {
  card: Card;
  size?: 'md' | 'lg';
  dim?: boolean;
  hint?: boolean;
  label: string;
  /** 传了才可点 */
  onClick?: () => void;
}) {
  const className = [
    'lc-card',
    `lc-c-${card.color ?? 'wild'}`,
    `is-${size}`,
    dim ? 'is-dim' : '',
    hint ? 'is-hint' : '',
    onClick ? 'is-clickable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (!onClick) {
    return (
      <span className={className} title={label}>
        <CardBody card={card} />
      </span>
    );
  }

  return (
    <button type="button" className={className} onClick={onClick} title={label} aria-label={label}>
      <CardBody card={card} />
    </button>
  );
}

function sortHand(hand: Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const colorA = a.color ? COLOR_ORDER[a.color] : 4;
    const colorB = b.color ? COLOR_ORDER[b.color] : 4;
    if (colorA !== colorB) return colorA - colorB;
    const kindA = KIND_ORDER[a.kind];
    const kindB = KIND_ORDER[b.kind];
    if (kindA !== kindB) return kindA - kindB;
    return (a.value ?? 0) - (b.value ?? 0);
  });
}

export default function LastCardGame({ api }: GameProps) {
  const [screen, setScreen] = useState<'config' | 'table'>('config');
  const [setup, setSetup] = useState<Setup>(() => readSetup(api));
  const [state, setState] = useState<GameState | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);

  const stateRef = useRef<GameState | null>(null);
  const rngRef = useRef(mulberry32(randomSeed()));

  const dispatch = (action: Action): boolean => {
    const current = stateRef.current;
    if (!current) return false;
    const result = applyAction(current, action, rngRef.current);
    if (!result.ok) {
      if (result.reason) api.toast(result.reason, 'warn');
      return false;
    }
    stateRef.current = result.state;
    setState(result.state);
    return true;
  };

  const start = () => {
    const game = createGame({
      playerCount: setup.playerCount,
      targetScore: setup.targetScore,
      stackDraw: setup.stackDraw,
      rng: rngRef.current,
    });
    stateRef.current = game;
    setState(game);
    setPicking(null);
    setScreen('table');
    api.storage.save(SETUP_KEY, setup);
  };

  /* ============================ 电脑回合 ============================ */

  useEffect(() => {
    if (screen !== 'table') return;
    if (!state || state.phase !== 'playing') return;
    const seat = state.players[state.current];
    if (!seat.isAI) return;

    // 忘了喊的电脑会「犹豫」得久一点，给玩家一点抓人的时间
    const delay = seat.vulnerable ? 1600 : 560;
    const timer = window.setTimeout(() => {
      const current = stateRef.current;
      if (!current || current.phase !== 'playing') return;
      const player = current.players[current.current];
      if (!player.isAI) return;
      const action = chooseAiAction(current, player.seat, rngRef.current);
      if (!action) return;
      if (!dispatch(action)) dispatch({ type: 'draw', seat: player.seat });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [state, screen]);

  /* ============================ 3 秒喊牌窗口 ============================ */

  const me = state ? state.players[0] : null;
  const myVulnerable = Boolean(
    screen === 'table' && state && state.phase === 'playing' && me?.vulnerable,
  );

  useEffect(() => {
    if (!myVulnerable) {
      setDeadline(null);
      return;
    }
    setDeadline(Date.now() + CALL_WINDOW_MS);
    const timer = window.setTimeout(() => {
      dispatch({ type: 'unoTimeout', seat: 0 });
    }, CALL_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [myVulnerable]);

  /* ============================ 配置界面 ============================ */

  if (screen === 'config' || !state) {
    return (
      <div className="lc-config">
        <div className="panel">
          <div className="lc-config-head">
            <span className="lc-config-art" aria-hidden="true">
              <LastCardGlyph />
            </span>
            <div>
              <h2>最后一张牌！</h2>
              <p className="muted small">受 UNO 的启发 · 牌面自己画，规则按通行打法重写</p>
            </div>
          </div>

          <p className="muted">
            每人 7 张，翻一张当起牌。轮到你时，出一张和桌面顶牌同色、同数字或同功能的牌；黑牌随时能出，
            出的时候指定颜色。先把手牌出完的人赢下这一局。
          </p>

          <h3>同桌人数</h3>
          <div className="lc-choice">
            {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, index) => MIN_PLAYERS + index).map(
              (count) => (
                <button
                  key={count}
                  type="button"
                  className={`btn btn-small ${setup.playerCount === count ? 'btn-primary' : ''}`}
                  onClick={() => setSetup((prev) => ({ ...prev, playerCount: count }))}
                >
                  {count} 人
                </button>
              ),
            )}
          </div>
          <p className="lc-note small">你坐 0 号位，其余都是电脑；2–8 人都能开。</p>

          <h3>打多久</h3>
          <div className="lc-choice">
            <button
              type="button"
              className={`btn btn-small ${setup.targetScore === 0 ? 'btn-primary' : ''}`}
              onClick={() => setSetup((prev) => ({ ...prev, targetScore: 0 }))}
            >
              只打单局
            </button>
            <button
              type="button"
              className={`btn btn-small ${setup.targetScore === MATCH_TARGET ? 'btn-primary' : ''}`}
              onClick={() => setSetup((prev) => ({ ...prev, targetScore: MATCH_TARGET }))}
            >
              先到 500 分
            </button>
          </div>
          <p className="lc-note small">
            整场按局累计：别人手里剩的牌按点数算给你，谁先到 500 分谁赢。
          </p>

          <h3>叠加</h3>
          <div className="lc-choice">
            <button
              type="button"
              className={`btn btn-small ${!setup.stackDraw ? 'btn-primary' : ''}`}
              onClick={() => setSetup((prev) => ({ ...prev, stackDraw: false }))}
            >
              关（默认）
            </button>
            <button
              type="button"
              className={`btn btn-small ${setup.stackDraw ? 'btn-primary' : ''}`}
              onClick={() => setSetup((prev) => ({ ...prev, stackDraw: true }))}
            >
              开
            </button>
          </div>
          <p className="lc-note small">
            打开以后 +2 能叠 +2、+4 能叠 +4（两种不能互叠），累计的张数由接不住的人一次摸完。
          </p>

          <div className="lc-choice lc-choice-start">
            <button type="button" className="btn btn-primary btn-large" onClick={start}>
              开始
            </button>
            <button type="button" className="btn btn-small" onClick={() => api.openRules()}>
              看规则
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ============================ 牌桌 ============================ */

  const top = topCard(state);
  const myTurn = state.phase === 'playing' && state.current === 0;
  const playable = state.phase === 'playing' ? playableCards(state, 0) : [];
  const playableIds = new Set(playable.map((card) => card.id));
  const hand = sortHand(state.players[0].hand);
  const drawnCard = state.drawnCardId;
  const catchable = catchableSeats(state, 0);
  const canDraw = myTurn && drawnCard === null;
  const canCall =
    state.phase === 'playing' &&
    !me?.called &&
    (state.players[0].hand.length === 1 ||
      (state.players[0].hand.length === 2 && myTurn));
  const currentSeat = state.players[state.current];

  const drawLabel = state.pending ? `认罚，摸 ${state.pending.total} 张` : '摸一张';

  const onDraw = () => {
    if (!canDraw) {
      if (myTurn && drawnCard !== null) api.toast('先决定刚摸到的那张出不出', 'info');
      return;
    }
    setPicking(null);
    dispatch({ type: 'draw', seat: 0 });
  };

  const onCardClick = (card: Card) => {
    const current = stateRef.current;
    if (!current || current.phase !== 'playing') return;
    if (current.current !== 0) {
      api.toast('还没轮到你', 'info');
      return;
    }
    if (current.drawnCardId !== null && card.id !== current.drawnCardId) {
      api.toast('摸完只能出刚摸到的那张，或者点「不出」', 'warn');
      return;
    }
    if (!playableIds.has(card.id)) {
      if (current.pending) {
        api.toast(
          `接不住要摸 ${current.pending.total} 张：只能叠 ${
            current.pending.kind === 'draw2' ? '+2' : '+4'
          }，或者点「${drawLabel}」`,
          'warn',
        );
      } else {
        api.toast('这张接不上：要同色、同数字或同功能', 'warn');
      }
      return;
    }
    if (card.kind === 'wild' || card.kind === 'wild4') {
      setPicking(card.id);
      return;
    }
    setPicking(null);
    dispatch({ type: 'play', seat: 0, cardId: card.id });
  };

  const playPicked = (color: CardColor) => {
    if (picking === null) return;
    const cardId = picking;
    setPicking(null);
    dispatch({ type: 'play', seat: 0, cardId, color });
  };

  const hint = (() => {
    if (state.phase === 'matchOver') return '整场结束了。';
    if (state.phase === 'roundOver') return '这一局结束了。';
    if (state.pending) {
      return myTurn
        ? `上家的罚牌累计 ${state.pending.total} 张：只能叠 ${
            state.pending.kind === 'draw2' ? '+2' : '+4'
          }，接不住就点「${drawLabel}」。`
        : `罚牌累计 ${state.pending.total} 张，等 ${currentSeat.name} 接。`;
    }
    if (!myTurn) return `${currentSeat.name} ${currentSeat.isAI ? '正在想…' : '的回合'}`;
    if (drawnCard !== null) return '摸到能接的牌：点它出掉，或者点「不出」交给下家。';
    if (state.players[0].vulnerable) return '只剩一张！快点「最后一张！」';
    if (playable.length === 0) return '手里没有能接的牌，点牌堆摸一张。';
    return '点一张亮起来的牌出掉；也可以先摸一张。';
  })();

  const resultHeading = (() => {
    if (state.phase === 'matchOver') {
      return state.matchWinner === 0
        ? '你先到 500 分，整场拿下'
        : `${state.players[state.matchWinner ?? 0].name} 先到 ${state.targetScore} 分`;
    }
    return state.roundWinner === 0
      ? '你赢下这一局'
      : `${state.players[state.roundWinner ?? 0].name} 赢下这一局`;
  })();

  return (
    <div className="lc-game">
      <section className="lc-stage">
        <div className="lc-opponents">
          {state.players
            .filter((player) => player.seat !== 0)
            .map((player) => {
              const isCurrent = state.phase === 'playing' && player.seat === state.current;
              const canCatch = catchable.includes(player.seat);
              return (
                <span
                  key={player.seat}
                  className={`lc-opp${isCurrent ? ' is-current' : ''}${
                    canCatch ? ' is-vulnerable' : ''
                  }`}
                >
                  <span className="lc-opp-dot" />
                  <span className="lc-opp-name">{player.name}</span>
                  <span className="lc-opp-count">{player.hand.length} 张</span>
                  {canCatch ? (
                    <button
                      type="button"
                      className="lc-catch"
                      onClick={() => dispatch({ type: 'catch', seat: 0, target: player.seat })}
                      title={`${player.name} 没喊「最后一张」，抓他罚摸 2 张`}
                    >
                      抓
                    </button>
                  ) : null}
                  {player.hand.length === 1 && !canCatch ? (
                    <span className="lc-uno-tag">最后一张</span>
                  ) : null}
                </span>
              );
            })}
        </div>

        <div className="lc-table">
          <div className="lc-piles">
            <button
              type="button"
              className="lc-deck"
              disabled={!canDraw}
              onClick={onDraw}
              title={`牌堆还剩 ${state.drawPile.length} 张`}
              aria-label={`摸一张，牌堆还剩 ${state.drawPile.length} 张`}
            >
              <LastCardGlyph />
              <span className="lc-deck-count">{state.drawPile.length}</span>
            </button>

            <div className="lc-top">
              {top ? <CardView card={top} size="lg" label={`桌面：${describeCard(top)}`} /> : null}
            </div>
          </div>

          <div className="lc-table-meta">
            <span className={`lc-color-chip lc-c-${state.activeColor ?? 'wild'}`}>
              <span className="lc-color-dot" />
              {state.activeColor ? `现在接 ${COLOR_NAMES[state.activeColor]}` : '起牌是变色：颜色随第一张'}
            </span>
            <span className="lc-direction">{directionLabel(state)}</span>
            {state.pending ? (
              <span className="lc-pending">累计罚牌 {state.pending.total} 张</span>
            ) : null}
          </div>
        </div>

        <div className="lc-me">
          <div className="lc-me-head">
            <span className="lc-me-name">你的手牌</span>
            <span className="lc-me-count">{state.players[0].hand.length} 张</span>
            {state.players[0].vulnerable ? (
              <span className="lc-uno-alert">
                <ClockGlyph />
                3 秒内点「最后一张！」
                <span
                  key={deadline ?? 0}
                  className="lc-uno-bar"
                  style={{ animationDuration: `${CALL_WINDOW_MS}ms` }}
                />
              </span>
            ) : null}
          </div>

          {picking !== null ? (
            <div className="lc-picker" role="group" aria-label="选一个颜色">
              <span className="lc-picker-title">把颜色定成</span>
              <div className="lc-picker-colors">
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`lc-swatch lc-c-${color}`}
                    onClick={() => playPicked(color)}
                  >
                    {COLOR_NAMES[color]}
                  </button>
                ))}
              </div>
              <button type="button" className="btn btn-tiny btn-ghost" onClick={() => setPicking(null)}>
                取消
              </button>
            </div>
          ) : null}

          <div className="lc-hand">
            {hand.map((card) => {
              const isPlayable = playableIds.has(card.id);
              return (
                <CardView
                  key={card.id}
                  card={card}
                  size="md"
                  dim={myTurn && !isPlayable}
                  hint={isPlayable}
                  label={`${describeCard(card)}${isPlayable ? '（可以出）' : ''}`}
                  onClick={() => onCardClick(card)}
                />
              );
            })}
          </div>
        </div>
      </section>

      <aside className="lc-panel">
        <div className={`lc-turn${myTurn ? ' is-me' : ''}`}>
          <span>
            {state.phase !== 'playing'
              ? '对局结束'
              : myTurn
                ? '轮到你'
                : `${currentSeat.name} 的回合`}
          </span>
          <span className="lc-turn-sub">第 {state.round} 局</span>
        </div>

        <ul className="lc-scores">
          {state.players.map((player) => (
            <li
              key={player.seat}
              className={`lc-score${
                state.phase === 'playing' && player.seat === state.current ? ' is-current' : ''
              }${player.seat === 0 ? ' is-me' : ''}`}
            >
              <span className="lc-score-name">{player.seat === 0 ? '你' : player.name}</span>
              <span className="lc-score-cards">{player.hand.length} 张</span>
              <span className="lc-score-points">{player.score} 分</span>
            </li>
          ))}
        </ul>

        <div className="lc-actions">
          <button
            type="button"
            className="btn btn-small"
            disabled={!canDraw}
            onClick={onDraw}
            title={canDraw ? drawLabel : '现在不能摸牌'}
          >
            {drawLabel}
          </button>
          <button
            type="button"
            className={`btn btn-small${drawnCard !== null && myTurn ? '' : ' btn-ghost'}`}
            disabled={!myTurn || drawnCard === null}
            onClick={() => dispatch({ type: 'pass', seat: 0 })}
          >
            不出
          </button>
          <button
            type="button"
            className={`btn btn-small lc-uno-btn${myVulnerable ? ' is-urgent' : ''}`}
            disabled={!canCall}
            onClick={() => dispatch({ type: 'callLast', seat: 0 })}
            title="只剩一张时要喊；手里剩两张、轮到你时也可以先喊"
          >
            最后一张！
          </button>
        </div>

        <p className="lc-hint">{hint}</p>

        <div className="lc-log">
          {state.log.slice(0, 4).map((line, index) => (
            <p key={`${line}-${index}`}>{line}</p>
          ))}
        </div>

        {state.phase !== 'playing' ? (
          <div className="lc-result">
            <h3>{resultHeading}</h3>
            <p className="lc-result-sub">
              这一局 {state.lastRoundPoints} 分 · 总分 {state.players[0].score}
              {state.targetScore > 0 ? ` / ${state.targetScore}` : ''}
            </p>
            <ul className="lc-result-hands">
              {state.players.map((player) => (
                <li key={player.seat}>
                  <span>{player.seat === 0 ? '你' : player.name}</span>
                  <span>
                    {player.seat === state.roundWinner
                      ? '出完了'
                      : `${player.hand.length} 张 · ${handPoints(player.hand)} 分`}
                  </span>
                </li>
              ))}
            </ul>
            <div className="lc-result-actions">
              {state.phase === 'matchOver' ? (
                <button type="button" className="btn btn-primary btn-small" onClick={start}>
                  重新开一场
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={() => dispatch({ type: 'nextRound' })}
                >
                  下一局
                </button>
              )}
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
