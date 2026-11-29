/**
 * 翻牌的纯逻辑：不碰 React / DOM，可以直接单测。
 * 界面只负责把返回值画出来，所以规则改动不会牵连渲染代码。
 */

export type PairKey =
  | 'wood'
  | 'stone'
  | 'iron'
  | 'gold'
  | 'diamond'
  | 'pickaxe'
  | 'sword'
  | 'shield'
  | 'log'
  | 'furnace'
  | 'dove'
  | 'crafting';

export interface MemoryCard {
  /** 牌在手牌里的唯一编号（同一对的两张不同） */
  uid: number;
  key: PairKey;
}

export type Rng = () => number;

/** 可复现的伪随机（测试 / 复盘用）。 */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = out[i];
    const b = out[j];
    out[i] = b;
    out[j] = a;
  }
  return out;
}

/** 每种图案各两张，洗好后发给玩家。 */
export function createDeck(keys: readonly PairKey[], rng: Rng = Math.random): MemoryCard[] {
  const cards: MemoryCard[] = [];
  for (const key of keys) {
    cards.push({ uid: cards.length, key });
    cards.push({ uid: cards.length, key });
  }
  return shuffle(cards, rng);
}

export interface BoardState {
  /** 当前翻开、还没判定的一到两张 */
  open: number[];
  /** 已经配对的牌 */
  matched: number[];
  /** 刚刚配错、正在展示的两张 */
  wrong: number[];
  moves: number;
  /** 配错后的翻回动画期间，不接受点击 */
  locked: boolean;
  done: boolean;
}

export function createBoard(): BoardState {
  return { open: [], matched: [], wrong: [], moves: 0, locked: false, done: false };
}

export type FlipOutcome = 'ignored' | 'first' | 'match' | 'miss' | 'win';

export interface FlipResult {
  state: BoardState;
  outcome: FlipOutcome;
}

/**
 * 翻一张牌。所有规则都在这里：
 * - 锁住 / 已配对 / 同一张翻两次 → ignored
 * - 这是第一张 → first
 * - 两张相同 → match，并进入 matched
 * - 两张不同 → miss，state.locked = true，等上层调用 resolveMiss 翻回去
 * - 全部配对 → win
 */
export function flipCard(state: BoardState, deck: readonly MemoryCard[], uid: number): FlipResult {
  if (state.done || state.locked) return { state, outcome: 'ignored' };
  if (state.open.includes(uid) || state.matched.includes(uid)) return { state, outcome: 'ignored' };

  const card = deck.find((item) => item.uid === uid);
  if (!card) return { state, outcome: 'ignored' };

  const open = [...state.open, uid];

  if (open.length < 2) {
    return { state: { ...state, open, wrong: [] }, outcome: 'first' };
  }

  const first = deck.find((item) => item.uid === open[0]);
  if (!first) return { state, outcome: 'ignored' };

  const moves = state.moves + 1;

  if (first.key === card.key) {
    const matched = [...state.matched, first.uid, card.uid];
    const done = matched.length === deck.length;
    return {
      state: { ...state, open: [], wrong: [], matched, moves, done },
      outcome: done ? 'win' : 'match',
    };
  }

  return {
    state: { ...state, open, wrong: [first.uid, card.uid], moves, locked: true },
    outcome: 'miss',
  };
}

/** 配错的两张翻回去。 */
export function resolveMiss(state: BoardState): BoardState {
  return { ...state, open: [], wrong: [], locked: false };
}

export function isWin(deck: readonly MemoryCard[], matched: readonly number[]): boolean {
  if (deck.length === 0) return false;
  const set = new Set(matched);
  return deck.every((card) => set.has(card.uid));
}

/** 毫秒 → 1:23 / 0:07 */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export interface SizePreset {
  id: 'easy' | 'normal' | 'hard';
  label: string;
  keys: PairKey[];
}

export const SIZES: SizePreset[] = [
  { id: 'easy', label: '4 对', keys: ['wood', 'stone', 'pickaxe', 'log'] },
  { id: 'normal', label: '6 对', keys: ['wood', 'stone', 'iron', 'pickaxe', 'sword', 'log'] },
  {
    id: 'hard',
    label: '8 对',
    keys: ['wood', 'stone', 'iron', 'gold', 'diamond', 'pickaxe', 'sword', 'shield'],
  },
];
