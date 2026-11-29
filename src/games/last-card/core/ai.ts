/**
 * 电脑玩家：只做「这一步出哪张」的判断，所有动作仍然走 rules.ts 的 applyAction。
 *
 * 取舍很简单：能出完就出完；手上同色的牌多就顺着这个色打；
 * 下家快出完时优先丢禁止 / 反转 / +2 / +4；黑牌留到接不上再动。
 */

import type { Rng } from '../../../lib/rng';
import { COLORS } from './deck';
import { playableCards } from './rules';
import type { Action, Card, CardColor, GameState } from './types';

/** 电脑忘喊「最后一张」的概率：留个小破绽，玩家才抓得到。 */
export const AI_FORGET_CHANCE = 0.15;
/** 只剩一张、已经被亮出「抓」时，电脑补救的概率。 */
export const AI_LATE_CALL_CHANCE = 0.5;

export function chooseAiAction(state: GameState, seat: number, rng: Rng): Action | null {
  if (state.phase !== 'playing') return null;
  if (state.current !== seat) return null;
  const me = state.players[seat];
  if (!me) return null;

  // 手里剩两张、轮到自己：先喊好「最后一张」，再出（有概率忘）
  if (me.hand.length === 2 && !me.called && rng() >= AI_FORGET_CHANCE) {
    return { type: 'callLast', seat };
  }

  // 只剩一张却没喊：多数时候会赶紧补救
  if (me.hand.length === 1 && me.vulnerable && rng() < AI_LATE_CALL_CHANCE) {
    return { type: 'callLast', seat };
  }

  const playable = playableCards(state, seat);

  // 叠加模式：能叠就叠，叠不了就认罚
  if (state.pending) {
    if (playable.length === 0) return { type: 'draw', seat };
    const pick = bestCard(state, seat, playable);
    return playAction(seat, pick, me.hand);
  }

  // 这一手已经摸过牌：只许出刚摸到的那张，或者不出
  if (state.drawnCardId !== null) {
    const drawn = playable.find((card) => card.id === state.drawnCardId);
    if (!drawn) return { type: 'pass', seat };
    return playAction(seat, drawn, me.hand);
  }

  if (playable.length === 0) return { type: 'draw', seat };

  const pick = bestCard(state, seat, playable);
  return playAction(seat, pick, me.hand);
}

function playAction(seat: number, card: Card, hand: Card[]): Action {
  if (card.kind === 'wild' || card.kind === 'wild4') {
    return { type: 'play', seat, cardId: card.id, color: pickColor(hand) };
  }
  return { type: 'play', seat, cardId: card.id };
}

/** 黑牌指定颜色：挑手里最多的那个色。 */
export function pickColor(hand: Card[]): CardColor {
  let best: CardColor = 'red';
  let bestCount = -1;
  for (const color of COLORS) {
    const count = hand.filter((card) => card.color === color).length;
    if (count > bestCount) {
      best = color;
      bestCount = count;
    }
  }
  return best;
}

function bestCard(state: GameState, seat: number, options: Card[]): Card {
  let best = options[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const card of options) {
    const score = scoreCard(state, seat, card);
    if (score > bestScore) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}

function scoreCard(state: GameState, seat: number, card: Card): number {
  const me = state.players[seat];
  const count = state.players.length;
  if (me.hand.length === 1) return 1000; // 出掉就赢，不挑

  const nextSeat = ((seat + state.direction) % count + count) % count;
  const next = state.players[nextSeat];
  const threat = Boolean(next && next.hand.length <= 2);

  let score: number;
  switch (card.kind) {
    case 'number':
      score = 60;
      break;
    case 'skip':
      score = 54;
      break;
    case 'reverse':
      score = 52;
      break;
    case 'draw2':
      score = 58;
      break;
    case 'wild':
      score = 24;
      break;
    default:
      score = 18;
      break;
  }

  // 顺着手里多的颜色打，下一手更接得上
  if (card.color) {
    const sameColor = me.hand.filter((item) => item.color === card.color).length - 1;
    score += sameColor * 3;
  }

  // 下家快出完了：控场牌更值钱
  if (threat) {
    if (card.kind === 'draw2' || card.kind === 'wild4') score += 40;
    if (card.kind === 'skip' || card.kind === 'reverse') score += 30;
  }

  // 两人局：禁止 / 反转 / 罚牌都等于「再出一手」
  if (count === 2 && (card.kind === 'skip' || card.kind === 'reverse' || card.kind === 'draw2')) {
    score += 12;
  }

  // 手牌越多越不该急着丢黑牌
  if (card.kind === 'wild' || card.kind === 'wild4') {
    score -= Math.min(me.hand.length, 7) * 2;
  }

  return score;
}
