/**
 * 「最后一张牌！」的全部规则，做成纯函数：`applyAction(state, action, rng)`。
 *
 * 口径照 TARGET.md（本站版）：
 * - 每人 7 张，翻一张当起牌；起牌是功能牌时按「发牌与起牌」那张表处理
 * - 同色 / 同数字 / 同功能都能接；变色、+4 变色随时能出
 * - 摸牌：摸到能接的可以马上出（只许出刚摸到的那张），也可以不出
 * - +4 没有质疑环节；叠加是开关，默认关，只许同种叠
 * - 剩一张要喊「最后一张」，没喊被抓 / 超时罚摸 2 张
 * - 有人出完立刻结算，别人手里剩的牌按点数全算给赢家；可打单局或先到 500
 */

import type { Rng } from '../../../lib/rng';
import { COLOR_NAMES, buildDeck, describeCard, handPoints, shuffle } from './deck';
import type {
  Action,
  ActionResult,
  Card,
  CardColor,
  GameState,
  PendingDraw,
  PlayerState,
} from './types';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const HAND_SIZE = 7;
/** 整场的目标分；单局模式用 0 表示。 */
export const MATCH_TARGET = 500;
/** 只剩一张时喊「最后一张」的窗口（毫秒）。 */
export const CALL_WINDOW_MS = 3000;

const DEFAULT_NAMES = ['你', '灰羽', '青豆', '老默', '阿蓝', '石斑', '半盏', '白露'];

/* ============================== 开局 ============================== */

export interface GameSetup {
  playerCount: number;
  /** 0 = 只打这一局；500 = 打整场 */
  targetScore?: number;
  /** 叠加开关，默认关 */
  stackDraw?: boolean;
  names?: string[];
  /** 每个座位是不是电脑；默认除 0 号外都是 */
  aiSeats?: boolean[];
  rng: Rng;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function makePlayers(setup: GameSetup, count: number): PlayerState[] {
  return Array.from({ length: count }, (_, seat) => ({
    seat,
    name: setup.names?.[seat] ?? DEFAULT_NAMES[seat] ?? `座位 ${seat + 1}`,
    isAI: setup.aiSeats?.[seat] ?? seat !== 0,
    hand: [],
    called: false,
    vulnerable: false,
    score: 0,
  }));
}

export function createGame(setup: GameSetup): GameState {
  const count = clamp(Math.round(setup.playerCount), MIN_PLAYERS, MAX_PLAYERS);
  const empty: GameState = {
    players: makePlayers(setup, count),
    drawPile: [],
    discard: [],
    activeColor: null,
    direction: 1,
    current: 0,
    pending: null,
    drawnCardId: null,
    phase: 'playing',
    round: 0,
    roundWinner: null,
    matchWinner: null,
    targetScore: setup.targetScore ?? 0,
    stackDraw: setup.stackDraw ?? false,
    lastRoundPoints: 0,
    turn: 0,
    log: [],
  };
  return dealRound(empty, setup.rng);
}

/**
 * 发下一局：洗牌、每人 7 张、翻起牌，再按起牌的种类决定谁先出。
 * 发牌人每局往下顺延一位，所以起手的人也一直在换。
 */
function dealRound(state: GameState, rng: Rng): GameState {
  const count = state.players.length;
  const round = state.round + 1;

  let deck = shuffle(buildDeck(), rng);
  const players = state.players.map((player) => ({
    ...player,
    hand: [] as Card[],
    called: false,
    vulnerable: false,
  }));

  for (let index = 0; index < HAND_SIZE; index += 1) {
    for (let seat = 0; seat < count; seat += 1) {
      players[seat].hand.push(deck.pop() as Card);
    }
  }

  // 起牌翻到 +4 变色：放回去重洗，再翻一张
  let start = deck.pop() as Card;
  let guard = 0;
  while (start.kind === 'wild4' && guard < 60) {
    deck.push(start);
    deck = shuffle(deck, rng);
    start = deck.pop() as Card;
    guard += 1;
  }

  const dealer = (round - 1) % count;
  let first = (dealer + 1) % count;
  let direction: 1 | -1 = 1;
  let activeColor: CardColor | null = start.color;
  const lines: string[] = [`第 ${round} 局：每人 ${HAND_SIZE} 张，起牌是 ${describeCard(start)}`];
  let startDraw: { seat: number; count: number } | null = null;

  if (start.kind === 'skip') {
    lines.push(`${players[first].name} 被起牌的「禁止」跳过，由下家先出`);
    first = (first + 1) % count;
  } else if (start.kind === 'reverse') {
    direction = -1;
    first = dealer;
    lines.push('起牌是反转：方向倒过来，由发牌的人先出');
  } else if (start.kind === 'draw2') {
    lines.push(`${players[first].name} 被起牌的 +2 罚摸 2 张并跳过`);
    startDraw = { seat: first, count: 2 };
    first = (first + 1) % count;
  } else if (start.kind === 'wild') {
    activeColor = null;
    lines.push('起牌是变色：第一家出什么颜色都行，等于由他定颜色');
  }

  const next: GameState = {
    ...state,
    players,
    drawPile: deck,
    discard: [start],
    activeColor,
    direction,
    current: first,
    pending: null,
    drawnCardId: null,
    phase: 'playing',
    round,
    roundWinner: null,
    matchWinner: null,
    lastRoundPoints: 0,
    turn: 0,
    log: lines.reverse(),
  };

  if (startDraw) {
    give(next, startDraw.seat, takeCards(next, startDraw.count, rng));
  }

  return next;
}

/* ============================== 小工具 ============================== */

function clone(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({ ...player, hand: [...player.hand] })),
    drawPile: [...state.drawPile],
    discard: [...state.discard],
    pending: state.pending ? { ...state.pending } : null,
    log: [...state.log],
  };
}

function fail(state: GameState, reason: string): ActionResult {
  return { ok: false, state, reason };
}

function pushLog(state: GameState, line: string): void {
  state.log = [line, ...state.log].slice(0, 40);
}

function nextSeat(state: GameState, from: number, steps = 1): number {
  const count = state.players.length;
  return (((from + state.direction * steps) % count) + count) % count;
}

function advance(state: GameState, steps: number): void {
  state.current = nextSeat(state, state.current, steps);
  state.drawnCardId = null;
  state.turn += 1;
}

function reshuffleDiscard(state: GameState, rng: Rng): void {
  if (state.discard.length <= 1) return;
  const top = state.discard[state.discard.length - 1];
  const rest = state.discard.slice(0, -1);
  state.discard = [top];
  state.drawPile = shuffle(rest, rng);
  pushLog(state, '牌堆摸空了：弃牌堆洗一洗，翻过来接着当牌堆');
}

function takeCards(state: GameState, count: number, rng: Rng): Card[] {
  const drawn: Card[] = [];
  for (let index = 0; index < count; index += 1) {
    if (state.drawPile.length === 0) reshuffleDiscard(state, rng);
    const card = state.drawPile.pop();
    if (!card) break;
    drawn.push(card);
  }
  return drawn;
}

/** 发牌给某人，顺手维护「只剩一张」的喊牌状态。 */
function give(state: GameState, seat: number, cards: Card[]): void {
  if (cards.length === 0) return;
  const player = state.players[seat];
  player.hand = [...player.hand, ...cards];
  if (player.hand.length !== 1) {
    player.called = false;
    player.vulnerable = false;
  }
}

/* ============================== 接牌判断 ============================== */

/** 这张牌能不能接桌面那张（不看「刚摸到」的限制）。 */
export function matchesTop(state: GameState, card: Card): boolean {
  if (card.kind === 'wild' || card.kind === 'wild4') return true;
  // 起牌翻到变色：第一家出什么颜色都行
  if (state.activeColor === null) return true;
  if (card.color === state.activeColor) return true;

  const top = state.discard[state.discard.length - 1];
  if (!top) return true;
  if (card.kind === 'number') return top.kind === 'number' && card.value === top.value;
  return top.kind === card.kind;
}

export function isPlayable(state: GameState, card: Card): boolean {
  if (state.phase !== 'playing') return false;
  if (state.pending) {
    if (!state.stackDraw) return false;
    return state.pending.kind === 'draw2' ? card.kind === 'draw2' : card.kind === 'wild4';
  }
  return matchesTop(state, card);
}

/** 这一手真正能出的牌（叠加、刚摸到的限制都算进去）。 */
export function playableCards(state: GameState, seat: number): Card[] {
  if (state.phase !== 'playing' || state.current !== seat) return [];
  const player = state.players[seat];
  if (!player) return [];
  if (state.drawnCardId !== null) {
    return player.hand.filter((card) => card.id === state.drawnCardId && isPlayable(state, card));
  }
  return player.hand.filter((card) => isPlayable(state, card));
}

/* ============================== 动作分发 ============================== */

export function applyAction(state: GameState, action: Action, rng: Rng): ActionResult {
  switch (action.type) {
    case 'play':
      return playCard(state, action, rng);
    case 'draw':
      return drawCard(state, action, rng);
    case 'pass':
      return passTurn(state, action);
    case 'callLast':
      return callLast(state, action);
    case 'catch':
      return catchPlayer(state, action, rng);
    case 'unoTimeout':
      return unoTimeout(state, action, rng);
    case 'nextRound':
      return startNextRound(state, rng);
  }
}

/* ============================== 出牌 ============================== */

function playCard(
  state: GameState,
  action: Extract<Action, { type: 'play' }>,
  rng: Rng,
): ActionResult {
  if (state.phase !== 'playing') return fail(state, '这一局已经结束了');
  if (action.seat !== state.current) return fail(state, '还没轮到你');
  const player = state.players[action.seat];
  if (!player) return fail(state, '没有这个座位');

  const card = player.hand.find((item) => item.id === action.cardId);
  if (!card) return fail(state, '手里没有这张牌');
  if (state.drawnCardId !== null && card.id !== state.drawnCardId) {
    return fail(state, '摸完只能出刚摸到的那张牌，或者不出');
  }
  if (!isPlayable(state, card)) return fail(state, '这张牌接不上');

  const wild = card.kind === 'wild' || card.kind === 'wild4';
  if (wild && !action.color) return fail(state, '黑牌要先指定一个颜色');

  const chosen: CardColor = wild ? (action.color as CardColor) : (card.color as CardColor);

  const next = clone(state);
  const me = next.players[action.seat];
  me.hand = me.hand.filter((item) => item.id !== card.id);
  next.discard = [...next.discard, card];
  next.drawnCardId = null;
  next.activeColor = wild ? chosen : card.color;

  // 出过牌的人，这一轮就不会再被「抓」了
  me.vulnerable = false;
  pushLog(
    next,
    `${me.name} 出了 ${describeCard(card)}${wild ? `，指定${COLOR_NAMES[chosen]}` : ''}`,
  );

  applyEffect(next, card, rng);

  if (me.hand.length === 0) {
    finishRound(next, me.seat, rng);
  } else if (me.hand.length === 1) {
    // 手里剩 2 张、轮到自己时先点好「最后一张」，这里就安全
    if (!me.called) me.vulnerable = true;
  }

  return { ok: true, state: next };
}

/** 牌面效果：跳过、反转、罚牌、换方向。 */
function applyEffect(state: GameState, card: Card, rng: Rng): void {
  const count = state.players.length;

  switch (card.kind) {
    case 'number':
    case 'wild':
      advance(state, 1);
      return;

    case 'skip': {
      const skipped = state.players[nextSeat(state, state.current, 1)];
      pushLog(state, `${skipped.name} 被禁止，跳过这一轮`);
      advance(state, 2);
      return;
    }

    case 'reverse': {
      state.direction = state.direction === 1 ? -1 : 1;
      if (count === 2) {
        pushLog(state, '两人局反转＝禁止：还是你接着出');
        advance(state, 2);
      } else {
        pushLog(state, '出牌方向反过来了');
        advance(state, 1);
      }
      return;
    }

    case 'draw2':
    case 'wild4': {
      const amount = card.kind === 'draw2' ? 2 : 4;
      if (state.stackDraw) {
        const kind: PendingDraw['kind'] = card.kind === 'draw2' ? 'draw2' : 'wild4';
        const total = (state.pending?.total ?? 0) + amount;
        state.pending = { kind, total };
        pushLog(state, `罚牌叠到 ${total} 张，接不住的要一次摸完`);
        advance(state, 1);
      } else {
        const victim = nextSeat(state, state.current, 1);
        give(state, victim, takeCards(state, amount, rng));
        pushLog(state, `${state.players[victim].name} 摸 ${amount} 张，并跳过这一轮`);
        advance(state, 2);
      }
      return;
    }
  }
}

/* ============================== 摸牌 / 不出 ============================== */

function drawCard(
  state: GameState,
  action: Extract<Action, { type: 'draw' }>,
  rng: Rng,
): ActionResult {
  if (state.phase !== 'playing') return fail(state, '这一局已经结束了');
  if (action.seat !== state.current) return fail(state, '还没轮到你');
  if (state.drawnCardId !== null) return fail(state, '先决定刚摸到的那张出不出');

  const next = clone(state);
  const me = next.players[action.seat];

  // 叠加模式：认罚，把累计的牌一次摸完，并跳过这一轮
  if (next.pending) {
    const total = next.pending.total;
    give(next, me.seat, takeCards(next, total, rng));
    pushLog(next, `${me.name} 接不住，一次摸 ${total} 张并跳过`);
    next.pending = null;
    advance(next, 1);
    return { ok: true, state: next };
  }

  const drawn = takeCards(next, 1, rng);
  if (drawn.length === 0) {
    pushLog(next, '一张牌都摸不着了，这一手只能过');
    advance(next, 1);
    return { ok: true, state: next };
  }

  give(next, me.seat, drawn);
  const card = drawn[0];
  pushLog(next, `${me.name} 摸了一张牌`);

  // 摸到能接的：可以马上出这一张（也可以留着，交给下家）
  if (matchesTop(next, card)) {
    next.drawnCardId = card.id;
  } else {
    advance(next, 1);
  }

  return { ok: true, state: next };
}

function passTurn(state: GameState, action: Extract<Action, { type: 'pass' }>): ActionResult {
  if (state.phase !== 'playing') return fail(state, '这一局已经结束了');
  if (action.seat !== state.current) return fail(state, '还没轮到你');
  if (state.drawnCardId === null) return fail(state, '没摸牌，不能直接跳过');

  const next = clone(state);
  pushLog(next, `${next.players[action.seat].name} 摸完不出，轮到下家`);
  advance(next, 1);
  return { ok: true, state: next };
}

/* ============================== 最后一张 ============================== */

function callLast(state: GameState, action: Extract<Action, { type: 'callLast' }>): ActionResult {
  if (state.phase !== 'playing') return fail(state, '这一局已经结束了');
  const player = state.players[action.seat];
  if (!player) return fail(state, '没有这个座位');
  if (player.called) return fail(state, '已经喊过了');

  const oneLeft = player.hand.length === 1;
  const beforeLast = player.hand.length === 2 && state.current === action.seat;
  if (!oneLeft && !beforeLast) {
    return fail(state, '剩最后一张（或轮到你这手只剩两张）才用得上');
  }

  const next = clone(state);
  const me = next.players[action.seat];
  me.called = true;
  me.vulnerable = false;
  pushLog(next, oneLeft ? `${me.name}：最后一张！` : `${me.name} 提前喊了「最后一张」`);
  return { ok: true, state: next };
}

function catchPlayer(
  state: GameState,
  action: Extract<Action, { type: 'catch' }>,
  rng: Rng,
): ActionResult {
  if (state.phase !== 'playing') return fail(state, '这一局已经结束了');
  const target = state.players[action.target];
  if (!target) return fail(state, '没有这个座位');
  if (action.target === action.seat) return fail(state, '不能抓自己');
  if (!target.vulnerable) return fail(state, `${target.name} 已经喊过了`);

  const next = clone(state);
  const victim = next.players[action.target];
  const catcher = next.players[action.seat];
  give(next, victim.seat, takeCards(next, 2, rng));
  victim.called = false;
  victim.vulnerable = false;
  pushLog(next, `${catcher.name} 抓到 ${victim.name} 没喊，罚他摸 2 张`);
  return { ok: true, state: next };
}

function unoTimeout(
  state: GameState,
  action: Extract<Action, { type: 'unoTimeout' }>,
  rng: Rng,
): ActionResult {
  // 这是计时器打过来的动作，局已经结束 / 已经喊过都属于正常情况，静默成功
  if (state.phase !== 'playing') return { ok: true, state };
  const player = state.players[action.seat];
  if (!player) return fail(state, '没有这个座位');
  if (!player.vulnerable) return { ok: true, state };

  const next = clone(state);
  const me = next.players[action.seat];
  give(next, me.seat, takeCards(next, 2, rng));
  me.called = false;
  me.vulnerable = false;
  pushLog(next, `${me.name} 没喊「最后一张」，超时罚摸 2 张`);
  return { ok: true, state: next };
}

/* ============================== 结算 ============================== */

function finishRound(state: GameState, winner: number, rng: Rng): void {
  // 用 +2 / +4 出完最后一张：下家照样先摸，再算分
  if (state.pending) {
    const victim = state.current;
    const total = state.pending.total;
    give(state, victim, takeCards(state, total, rng));
    pushLog(state, `${state.players[victim].name} 摸 ${total} 张`);
    state.pending = null;
  }

  const winnerPlayer = state.players[winner];
  let points = 0;
  for (const player of state.players) {
    if (player.seat === winner) continue;
    points += handPoints(player.hand);
  }

  winnerPlayer.score += points;
  state.roundWinner = winner;
  state.lastRoundPoints = points;
  state.phase =
    state.targetScore > 0 && winnerPlayer.score >= state.targetScore ? 'matchOver' : 'roundOver';
  state.matchWinner = state.phase === 'matchOver' ? winner : null;
  pushLog(state, `${winnerPlayer.name} 出完了手牌，这一局得 ${points} 分`);
}

function startNextRound(state: GameState, rng: Rng): ActionResult {
  if (state.phase === 'playing') return fail(state, '这一局还没打完');
  if (state.phase === 'matchOver') return fail(state, '整场已经结束了');
  return { ok: true, state: dealRound(state, rng) };
}

/* ============================== 给界面用的小查询 ============================== */

export function topCard(state: GameState): Card | undefined {
  return state.discard[state.discard.length - 1];
}

/** 谁忘了喊、可以被抓。 */
export function catchableSeats(state: GameState, seat: number): number[] {
  if (state.phase !== 'playing') return [];
  return state.players
    .filter((player) => player.seat !== seat && player.vulnerable)
    .map((player) => player.seat);
}

/** 出牌方向的一句话，给面板用。 */
export function directionLabel(state: GameState): string {
  if (state.players.length === 2) return '两人局：反转＝禁止';
  return state.direction === 1 ? '顺时针' : '逆时针';
}
