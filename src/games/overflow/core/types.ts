/**
 * 溢出！· 数据模型。
 * 规则口径见 docs/rules/overflow-review.md（已确认版）。
 */

export type Line = 'row' | 'col';
export type Dir = -1 | 1;
export type BlockKind = 'block' | 'immovable';
export type Tone = 'p1' | 'p2' | 'accent' | 'gold' | 'diamond';

export interface Block {
  id: number;
  owner: number;
  kind: BlockKind;
}

/** null = 灰色（空位） */
export type Cell = Block | null;

export interface Seat {
  id: number;
  name: string;
  isAI: boolean;
  alive: boolean;
  /** 无法推动的方块是否还在手中 */
  inHand: boolean;
  tone: Tone;
}

export type Action =
  | { type: 'placeBlock'; x: number; y: number }
  | { type: 'shift'; line: Line; index: number; dir: Dir }
  | { type: 'placeImmovable'; x: number; y: number }
  | { type: 'takeImmovable' };

export interface RemovedEvent {
  block: Block;
  x: number;
  y: number;
}

export interface ActionResult {
  ok: boolean;
  state: GameState;
  reason?: string;
  removed?: RemovedEvent;
}

export interface GameState {
  size: number;
  cells: Cell[];
  seats: Seat[];
  /** 当前行动座位在 seats 里的下标 */
  current: number;
  phase: 'setup' | 'play' | 'over';
  /** 上一步操作，用于「不能做上一步的逆向操作」 */
  lastAction: Action | null;
  winner: number | null;
  turn: number;
  nextId: number;
  log: string[];
}

export const SIZE = 7;
export const CENTER = 3;
export const SEAT_TONES: Tone[] = ['p1', 'p2', 'diamond', 'gold'];
export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;
