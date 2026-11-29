/**
 * 浮萍棋 · 数据模型与可调参数。
 * 规则口径见 docs/rules/duckweed-review.md（已确认版）。
 */

export type PlayerIndex = 0 | 1;
export type Side = 'n' | 'e' | 's' | 'w';
export type Phase = 'setup' | 'play' | 'over';
export type WinReason = 'kill' | 'center' | 'timeout';

export interface Cell {
  x: number;
  y: number;
}

export interface Vec {
  x: number;
  y: number;
}

export interface Duckweed extends Cell {
  owner: PlayerIndex;
}

export interface Rock extends Cell {
  owner: PlayerIndex;
}

/** 隔板锚定在某个格子的某条边上；同一条边只允许有一块。 */
export interface Partition {
  id: number;
  owner: PlayerIndex;
  x: number;
  y: number;
  side: Side;
}

export interface Player {
  index: PlayerIndex;
  name: string;
  pos: Cell;
  hp: number;
  /** 手上还没放下的浮萍 */
  duckweed: number;
  /** 手上还没放下的隔板 */
  walls: number;
  /** 打中对手的次数（超时平局时用来分胜负） */
  hits: number;
}

export type BlockKind = 'wall' | 'rock' | 'player' | 'out';

export interface RayResult {
  /** 折线，用于绘制弹道 */
  points: Vec[];
  hit: boolean;
  blocked: BlockKind | null;
}

export interface Shot {
  from: Cell;
  /** 玩家选的方向 */
  angle: number;
  /** 加上散布后的实际方向 */
  actual: number;
  points: Vec[];
  hit: boolean;
  blocked: BlockKind | null;
}

export type Action =
  | { type: 'placeDuckweed'; cell: Cell }
  | { type: 'removeDuckweed'; cell: Cell }
  | { type: 'jump'; cell: Cell }
  | { type: 'shoot'; angle: number }
  | { type: 'placeWall'; key: string }
  | { type: 'removeWall'; id: number }
  | { type: 'rotateWall'; id: number; side: Side }
  | { type: 'buyDuckweed' }
  | { type: 'buyWall' }
  | { type: 'endTurn' };

export interface GameState {
  size: number;
  players: [Player, Player];
  duckweeds: Duckweed[];
  rocks: Rock[];
  partitions: Partition[];
  current: PlayerIndex;
  ap: number;
  /** 本回合是否已经射过箭（每回合只能射一次） */
  shotUsed: boolean;
  turn: number;
  phase: Phase;
  winner: PlayerIndex | null;
  winReason: WinReason | null;
  lastShot: Shot | null;
  log: string[];
}

export interface ActionResult {
  ok: boolean;
  state: GameState;
  reason?: string;
  shot?: Shot;
}

export type Rng = () => number;

/* ============================ 可调参数 ============================ */

export const BOARD_SIZE = 13;
/** 中央胜利区：行 5–7 × 列 5–7 */
export const CENTER_FROM = 5;
export const CENTER_TO = 7;

export const AP_PER_TURN = 3;
export const HP_MAX = 4;
/** 可达距离：格心欧氏距离 */
export const REACH = 3;
/** 射击散布：±6° */
export const SPREAD_DEG = 6;
export const SPREAD_RAD = (SPREAD_DEG * Math.PI) / 180;
/** 浮萍库存上限 */
export const DUCKWEED_CAP = 12;
/** 隔板手上上限 / 场上上限 */
export const WALL_HAND_CAP = 8;
export const WALLS_ON_BOARD_MAX = 8;
/** 超时：半回合（一次行动权）上限 */
export const TURN_LIMIT = 120;
/** 开局每人障碍数 */
export const ROCKS_PER_PLAYER = 5;
/** 自己半场的行数（离自己底线 6 行） */
export const HOME_ROWS = 6;
