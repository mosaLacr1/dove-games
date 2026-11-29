/**
 * 「最后一张牌！」的纯类型：牌、座位、桌面状态、动作。
 * 这里不 import React，也不碰 window —— rules.ts 可以整块拿去做单测。
 */

export type CardColor = 'red' | 'yellow' | 'green' | 'blue';

/** 数字牌，加五种功能牌：禁止（跳过）、反转、+2、变色、+4 变色。 */
export type CardKind = 'number' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface Card {
  /** 整副牌里唯一，UI 拿它当 key，也用来认出「刚摸到的那张」 */
  id: number;
  kind: CardKind;
  /** 黑牌没有颜色 */
  color: CardColor | null;
  /** 只有数字牌有面值，其余为 null */
  value: number | null;
}

export interface PlayerState {
  seat: number;
  name: string;
  isAI: boolean;
  hand: Card[];
  /** 已经为「只剩一张」喊过 */
  called: boolean;
  /** 只剩一张却没喊，别人还能抓 */
  vulnerable: boolean;
  /** 整场累计分 */
  score: number;
}

export type Phase = 'playing' | 'roundOver' | 'matchOver';

/** 叠加模式里累积的罚牌：只有同种能继续叠。 */
export interface PendingDraw {
  kind: 'draw2' | 'wild4';
  total: number;
}

export interface GameState {
  players: PlayerState[];
  drawPile: Card[];
  /** 弃牌堆，最后一张是桌面顶牌 */
  discard: Card[];
  /** 现在要接的颜色；起牌翻到变色时为 null，第一家出什么颜色都行 */
  activeColor: CardColor | null;
  direction: 1 | -1;
  current: number;
  pending: PendingDraw | null;
  /** 本轮摸到、只允许马上打出去的那张牌 */
  drawnCardId: number | null;
  phase: Phase;
  round: number;
  roundWinner: number | null;
  matchWinner: number | null;
  /** 0 = 只打单局 */
  targetScore: number;
  stackDraw: boolean;
  /** 刚结束的这一局赢家拿了多少分 */
  lastRoundPoints: number;
  turn: number;
  /** 最新的在最前面 */
  log: string[];
}

export type Action =
  | { type: 'play'; seat: number; cardId: number; color?: CardColor }
  | { type: 'draw'; seat: number }
  /** 摸完牌决定不出，把这一手交出去 */
  | { type: 'pass'; seat: number }
  | { type: 'callLast'; seat: number }
  | { type: 'catch'; seat: number; target: number }
  /** 3 秒窗口过了还没喊，自动罚摸 */
  | { type: 'unoTimeout'; seat: number }
  /** 结算之后开下一局 */
  | { type: 'nextRound' };

export interface ActionResult {
  ok: boolean;
  state: GameState;
  /** 失败时给玩家看的一句话 */
  reason?: string;
}
