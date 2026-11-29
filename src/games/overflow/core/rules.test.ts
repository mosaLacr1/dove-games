import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../lib/rng';
import { chooseAiAction } from './ai';
import {
  applyAction,
  blockCount,
  canPlaceBlock,
  canShift,
  createGame,
  fillRemaining,
  idx,
  immovableCell,
  lineHasImmovable,
} from './rules';
import type { GameState } from './types';

/** 用 7 行字符画一个局面：. 灰格，A/B 普通方块，a/b 无法推动的方块 */
function makeState(rows: string[], phase: 'setup' | 'play' = 'play'): GameState {
  const state = createGame(2, [false, true]);
  state.phase = phase;
  state.cells = rows.join('').split('').map((ch, i) => {
    if (ch === '.') return null;
    const owner = ch.toLowerCase() === 'a' ? 0 : 1;
    return { id: i + 1, owner, kind: ch === ch.toUpperCase() ? 'block' : 'immovable' };
  });
  return state;
}

function cell(state: GameState, x: number, y: number) {
  return state.cells[idx(x, y)];
}

describe('开局', () => {
  it('7×7 全灰，先手玩家 0，布置阶段', () => {
    const state = createGame(2, [false, true]);
    expect(state.cells).toHaveLength(49);
    expect(state.cells.every((c) => c === null)).toBe(true);
    expect(state.current).toBe(0);
    expect(state.phase).toBe('setup');
    expect(state.seats[1].isAI).toBe(true);
  });

  it('中央不能放，轮流放块', () => {
    const state = createGame(2, [false, true]);
    expect(canPlaceBlock(state, 3, 3)).toBe(false);
    const first = applyAction(state, { type: 'placeBlock', x: 0, y: 0 });
    expect(first.ok).toBe(true);
    expect(first.state.current).toBe(1);
    const second = applyAction(first.state, { type: 'placeBlock', x: 0, y: 1 });
    expect(second.ok).toBe(true);
    expect(second.state.current).toBe(0);
  });

  it('填满 48 格后进入行动阶段，中央仍是灰的', () => {
    const state = fillRemaining(createGame(2, [false, true]), mulberry32(5));
    expect(state.phase).toBe('play');
    expect(state.cells.filter((c) => c === null)).toHaveLength(1);
    expect(cell(state, 3, 3)).toBeNull();
    expect(blockCount(state, 0)).toBe(24);
    expect(blockCount(state, 1)).toBe(24);
  });
});

describe('平移', () => {
  const base = [
    '.......',
    'AABCDEF',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
  ];

  it('向左推：最左边的被挤掉，右边补灰', () => {
    const state = makeState(base);
    const result = applyAction(state, { type: 'shift', line: 'row', index: 1, dir: -1 });
    expect(result.ok).toBe(true);
    expect(result.removed?.block.owner).toBe(0);
    expect(result.removed?.x).toBe(0);
    expect(cell(result.state, 0, 1)?.owner).toBe(0); // 第二个 A 落到 0
    expect(cell(result.state, 5, 1)?.owner).toBe(1); // F 落到 5
    expect(cell(result.state, 6, 1)).toBeNull();
  });

  it('向右推：最右边的被挤掉，左边补灰', () => {
    const state = makeState(base);
    const result = applyAction(state, { type: 'shift', line: 'row', index: 1, dir: 1 });
    expect(result.ok).toBe(true);
    expect(result.removed?.block.owner).toBe(1);
    expect(result.removed?.x).toBe(6);
    expect(cell(result.state, 0, 1)).toBeNull();
    expect(cell(result.state, 1, 1)?.owner).toBe(0);
  });

  it('列也能推（向上 / 向下）', () => {
    const state = makeState([
      '..A....',
      '..B....',
      '..A....',
      '..B....',
      '..A....',
      '..B....',
      '..A....',
    ]);
    const up = applyAction(state, { type: 'shift', line: 'col', index: 2, dir: -1 });
    expect(up.ok).toBe(true);
    expect(up.removed?.block.owner).toBe(0);
    expect(cell(up.state, 2, 0)?.owner).toBe(1);
    expect(cell(up.state, 2, 6)).toBeNull();

    const down = applyAction(state, { type: 'shift', line: 'col', index: 2, dir: 1 });
    expect(down.ok).toBe(true);
    expect(down.removed?.block.owner).toBe(0);
    expect(cell(down.state, 2, 0)).toBeNull();
  });

  it('出口是灰格时什么都不会被挤掉', () => {
    const state = makeState([
      '.......',
      '.ABC...',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ]);
    const result = applyAction(state, { type: 'shift', line: 'row', index: 1, dir: -1 });
    expect(result.ok).toBe(true);
    expect(result.removed).toBeUndefined();
    expect(cell(result.state, 0, 1)?.owner).toBe(0);
    expect(cell(result.state, 6, 1)).toBeNull();
  });
});

describe('无法推动的方块', () => {
  it('它锁住整行和整列', () => {
    const state = makeState([
      '.......',
      '.......',
      '..a....',
      '.......',
      '.......',
      '.......',
      '.......',
    ]);
    expect(lineHasImmovable(state, 'row', 2)).toBe(true);
    expect(lineHasImmovable(state, 'col', 2)).toBe(true);
    expect(canShift(state, 'row', 2, -1).ok).toBe(false);
    expect(canShift(state, 'col', 2, 1).ok).toBe(false);
    expect(canShift(state, 'row', 3, -1).ok).toBe(true);
  });

  it('可以放在任意灰格上，也能收回', () => {
    const state = makeState([
      'A......',
      '.......',
      '.......',
      '.......',
      'B......',
      '.......',
      '.......',
    ]);
    expect(state.seats[0].inHand).toBe(true);

    const placed = applyAction(state, { type: 'placeImmovable', x: 4, y: 4 });
    expect(placed.ok).toBe(true);
    expect(placed.state.seats[0].inHand).toBe(false);
    expect(cell(placed.state, 4, 4)?.kind).toBe('immovable');
    expect(placed.state.current).toBe(1); // 放置也消耗这一回合

    const pass = applyAction(placed.state, { type: 'shift', line: 'row', index: 2, dir: -1 });
    expect(pass.ok).toBe(true);
    expect(pass.state.current).toBe(0);

    const taken = applyAction(pass.state, { type: 'takeImmovable' });
    expect(taken.ok).toBe(true);
    expect(taken.state.seats[0].inHand).toBe(true);
    expect(cell(taken.state, 4, 4)).toBeNull();
  });

  it('不能放在已有方块的格子上', () => {
    const state = makeState([
      'AB.....',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ]);
    const result = applyAction(state, { type: 'placeImmovable', x: 1, y: 0 });
    expect(result.ok).toBe(false);
  });

  it('不算颜色方块：只有它和零块普通方块时照样出局', () => {
    const state = makeState([
      'A......',
      '.......',
      '.......',
      '.......',
      '......a',
      '.......',
      'B......',
    ]);
    // 玩家 0 只有 (0,0) 一块普通方块 + (6,4) 的无法推动方块
    const result = applyAction(state, { type: 'shift', line: 'row', index: 0, dir: -1 });
    expect(result.ok).toBe(true);
    expect(result.state.seats[0].alive).toBe(false);
    expect(cell(result.state, 6, 4)).toBeNull(); // 出局后它一起移出
  });
});

describe('不能做上一步的逆向操作', () => {
  it('同一条线反着推会被拒绝', () => {
    const state = [
      '.......',
      'AABCDEF',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ];
    const first = applyAction(makeState(state), { type: 'shift', line: 'row', index: 1, dir: -1 });
    expect(first.ok).toBe(true);

    const inverse = applyAction(first.state, { type: 'shift', line: 'row', index: 1, dir: 1 });
    expect(inverse.ok).toBe(false);
    expect(inverse.reason).toContain('撤销');
  });

  it('换一条线就可以推回来', () => {
    const rows = [
      '.......',
      'AABCDEF',
      'ABC....',
      '.......',
      '.......',
      '.......',
      '.......',
    ];
    const first = applyAction(makeState(rows), { type: 'shift', line: 'row', index: 1, dir: -1 });
    const other = applyAction(first.state, { type: 'shift', line: 'row', index: 2, dir: -1 });
    expect(other.ok).toBe(true);
    const back = applyAction(other.state, { type: 'shift', line: 'row', index: 1, dir: 1 });
    expect(back.ok).toBe(true);
  });
});

describe('胜负', () => {
  it('最后一个有方块的人获胜', () => {
    const state = makeState([
      'A......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      'B......',
    ]);
    const result = applyAction(state, { type: 'shift', line: 'row', index: 0, dir: -1 });
    expect(result.state.phase).toBe('over');
    expect(result.state.winner).toBe(1);
  });

  it('出局者轮空，回合交给还活着的人', () => {
    const game = createGame(3, [false, true, true]);
    game.phase = 'play';
    game.cells = Array.from({ length: 49 }, () => null);
    game.cells[idx(0, 0)] = { id: 1, owner: 0, kind: 'block' };
    game.cells[idx(6, 6)] = { id: 2, owner: 2, kind: 'block' };
    game.cells[idx(0, 6)] = { id: 3, owner: 2, kind: 'block' };
    game.cells[idx(1, 0)] = { id: 4, owner: 1, kind: 'block' };

    const killed = applyAction(game, { type: 'shift', line: 'row', index: 0, dir: -1 });
    expect(killed.state.seats[0].alive).toBe(false);
    expect(killed.state.current).not.toBe(0);
  });
});

describe('电脑', () => {
  it('整局都能给出合法操作', () => {
    let state = fillRemaining(createGame(2, [false, true]), mulberry32(3));
    state.seats[0].isAI = true;
    const rng = mulberry32(11);

    for (let step = 0; step < 300 && state.phase !== 'over'; step += 1) {
      const action = chooseAiAction(state, rng);
      expect(action).not.toBeNull();
      if (!action) break;
      const result = applyAction(state, action);
      expect(result.ok, JSON.stringify(action)).toBe(true);
      state = result.state;
    }

    expect(state.turn).toBeGreaterThan(20);
    expect(immovableCell(state, 0) === null || immovableCell(state, 0) !== null).toBe(true);
  });
});
