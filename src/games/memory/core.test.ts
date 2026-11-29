import { describe, expect, it } from 'vitest';
import {
  SIZES,
  createBoard,
  createDeck,
  flipCard,
  formatDuration,
  isWin,
  mulberry32,
  resolveMiss,
  shuffle,
} from './core';
import type { BoardState, MemoryCard } from './core';

function pairUids(deck: MemoryCard[], key: MemoryCard['key']): number[] {
  return deck.filter((card) => card.key === key).map((card) => card.uid);
}

describe('牌堆', () => {
  it('每种图案正好两张', () => {
    const deck = createDeck(SIZES[1].keys, mulberry32(7));
    expect(deck).toHaveLength(SIZES[1].keys.length * 2);
    for (const key of SIZES[1].keys) {
      expect(deck.filter((card) => card.key === key)).toHaveLength(2);
    }
  });

  it('uid 不重复', () => {
    const deck = createDeck(SIZES[2].keys, mulberry32(11));
    expect(new Set(deck.map((card) => card.uid)).size).toBe(deck.length);
  });

  it('同一个种子洗出同一副牌', () => {
    const a = createDeck(SIZES[1].keys, mulberry32(42)).map((card) => card.key);
    const b = createDeck(SIZES[1].keys, mulberry32(42)).map((card) => card.key);
    expect(a).toEqual(b);
  });

  it('洗牌不丢牌不多牌', () => {
    const out = shuffle([1, 2, 3, 4, 5, 6], mulberry32(3));
    expect(out).toHaveLength(6);
    expect([...out].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('翻牌规则', () => {
  const deck = createDeck(['wood', 'stone', 'log', 'pickaxe'] as const, mulberry32(9));
  const [woodA, woodB] = pairUids(deck, 'wood');
  const [stoneA] = pairUids(deck, 'stone');

  it('第一张只是翻开，不加步数', () => {
    const result = flipCard(createBoard(), deck, woodA);
    expect(result.outcome).toBe('first');
    expect(result.state.open).toEqual([woodA]);
    expect(result.state.moves).toBe(0);
  });

  it('同一张翻两次会被忽略', () => {
    const first = flipCard(createBoard(), deck, woodA);
    const second = flipCard(first.state, deck, woodA);
    expect(second.outcome).toBe('ignored');
    expect(second.state.open).toEqual([woodA]);
  });

  it('配对成功会进 matched，并清空 open', () => {
    const first = flipCard(createBoard(), deck, woodA);
    const second = flipCard(first.state, deck, woodB);
    expect(second.outcome).toBe('match');
    expect(second.state.matched.sort()).toEqual([woodA, woodB].sort());
    expect(second.state.open).toEqual([]);
    expect(second.state.moves).toBe(1);
  });

  it('配错会锁住，翻回后解锁', () => {
    const first = flipCard(createBoard(), deck, woodA);
    const second = flipCard(first.state, deck, stoneA);
    expect(second.outcome).toBe('miss');
    expect(second.state.locked).toBe(true);
    expect(second.state.wrong).toHaveLength(2);

    const unlocked = resolveMiss(second.state);
    expect(unlocked.locked).toBe(false);
    expect(unlocked.open).toEqual([]);
    expect(unlocked.wrong).toEqual([]);
    expect(unlocked.moves).toBe(1);
  });

  it('锁住期间的点击无效', () => {
    const first = flipCard(createBoard(), deck, woodA);
    const second = flipCard(first.state, deck, stoneA);
    const third = flipCard(second.state, deck, woodB);
    expect(third.outcome).toBe('ignored');
    expect(third.state.matched).toEqual([]);
  });

  it('已配对的牌不能再翻', () => {
    const first = flipCard(createBoard(), deck, woodA);
    const second = flipCard(first.state, deck, woodB);
    const again = flipCard(second.state, deck, woodA);
    expect(again.outcome).toBe('ignored');
  });

  it('全部配对后判定胜利，步数正确', () => {
    let state: BoardState = createBoard();
    const keys = [...new Set(deck.map((card) => card.key))];
    let outcome = 'first';

    for (const key of keys) {
      const [a, b] = pairUids(deck, key);
      state = flipCard(state, deck, a).state;
      const paired = flipCard(state, deck, b);
      state = paired.state;
      outcome = paired.outcome;
    }

    expect(outcome).toBe('win');
    expect(state.done).toBe(true);
    expect(state.moves).toBe(keys.length);
    expect(isWin(deck, state.matched)).toBe(true);
    expect(flipCard(state, deck, 0).outcome).toBe('ignored');
  });
});

describe('显示格式', () => {
  it('用时格式化', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(7_400)).toBe('0:07');
    expect(formatDuration(83_000)).toBe('1:23');
  });
});
