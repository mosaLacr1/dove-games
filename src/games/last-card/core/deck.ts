/**
 * 一副 108 张的牌：四色各 25 张（0 一张、1–9 各两张、禁止/反转/+2 各两张），
 * 外加 4 张变色、4 张 +4 变色。规则见 TARGET.md 的「一副 UNO 牌」一节。
 */

import type { Rng } from '../../../lib/rng';
import type { Card, CardColor } from './types';

export const COLORS: CardColor[] = ['red', 'yellow', 'green', 'blue'];

export const COLOR_NAMES: Record<CardColor, string> = {
  red: '红',
  yellow: '黄',
  green: '绿',
  blue: '蓝',
};

/** 一分牌值多少分：数字按面值，功能牌 20，黑牌 50。 */
export function cardPoints(card: Card): number {
  switch (card.kind) {
    case 'number':
      return card.value ?? 0;
    case 'skip':
    case 'reverse':
    case 'draw2':
      return 20;
    default:
      return 50;
  }
}

export function handPoints(hand: Card[]): number {
  return hand.reduce((sum, card) => sum + cardPoints(card), 0);
}

/** 「红 7」「蓝 +2」「变色」这种读法，日志和 aria-label 都用它。 */
export function describeCard(card: Card): string {
  const color = card.color ? COLOR_NAMES[card.color] : '';
  switch (card.kind) {
    case 'number':
      return `${color} ${card.value}`;
    case 'skip':
      return `${color}禁止`;
    case 'reverse':
      return `${color}反转`;
    case 'draw2':
      return `${color} +2`;
    case 'wild':
      return '变色';
    default:
      return '+4 变色';
  }
}

/** 完整的一副牌，id 从 0 一直排到 107。 */
export function buildDeck(): Card[] {
  const deck: Card[] = [];
  let id = 0;

  for (const color of COLORS) {
    deck.push({ id: id++, kind: 'number', color, value: 0 });
    for (let value = 1; value <= 9; value += 1) {
      deck.push({ id: id++, kind: 'number', color, value });
      deck.push({ id: id++, kind: 'number', color, value });
    }
    for (let copy = 0; copy < 2; copy += 1) {
      deck.push({ id: id++, kind: 'skip', color, value: null });
      deck.push({ id: id++, kind: 'reverse', color, value: null });
      deck.push({ id: id++, kind: 'draw2', color, value: null });
    }
  }

  for (let copy = 0; copy < 4; copy += 1) {
    deck.push({ id: id++, kind: 'wild', color: null, value: null });
  }
  for (let copy = 0; copy < 4; copy += 1) {
    deck.push({ id: id++, kind: 'wild4', color: null, value: null });
  }

  return deck;
}

/** Fisher–Yates，返回新数组；随机源由调用方传入，方便复现。 */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
