import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../lib/rng';
import { angleBetween, castRay, edgeKeyOf, isCenterCell, rayWouldHit } from './board';
import { chooseAiAction } from './ai';
import {
  applyAction,
  canJump,
  canPlaceDuckweed,
  canPlaceSetupRock,
  canPlaceWall,
  canRemoveWall,
  canRotateWall,
  createInitialState,
  emptyPlayState,
  finishSetup,
} from './rules';
import type { Cell, GameState } from './types';
import { TURN_LIMIT } from './types';

const rng = () => mulberry32(7);

describe('开局', () => {
  it('两人对角，各带 1 块浮萍和 1 块隔板', () => {
    const state = createInitialState();
    expect(state.players[0].pos).toEqual({ x: 0, y: 0 });
    expect(state.players[1].pos).toEqual({ x: 12, y: 12 });
    expect(state.duckweeds).toHaveLength(2);
    expect(state.players[0].walls).toBe(1);
    expect(state.phase).toBe('setup');
    expect(state.ap).toBe(3);
  });

  it('障碍只能放在自己半场，且避开起始格与中央', () => {
    const state = createInitialState();
    expect(canPlaceSetupRock(state, { x: 3, y: 2 }, 0)).toBe(true);
    expect(canPlaceSetupRock(state, { x: 3, y: 8 }, 0)).toBe(false);
    expect(canPlaceSetupRock(state, { x: 6, y: 6 }, 0)).toBe(false);
    expect(canPlaceSetupRock(state, { x: 0, y: 0 }, 0)).toBe(false);
  });

  it('布置结束后电脑也有 5 块障碍，进入对局', () => {
    const state = finishSetup(createInitialState(), mulberry32(3));
    expect(state.phase).toBe('play');
    expect(state.rocks.filter((r) => r.owner === 0)).toHaveLength(0);
    expect(state.rocks.filter((r) => r.owner === 1)).toHaveLength(5);
    expect(state.current).toBe(0);
  });
});

describe('浮萍', () => {
  it('只能放在 3 格内', () => {
    const state = emptyPlayState();
    state.players[0].duckweed = 5;
    expect(canPlaceDuckweed(state, { x: 3, y: 0 })).toBe(true);
    expect(canPlaceDuckweed(state, { x: 2, y: 2 })).toBe(true);
    expect(canPlaceDuckweed(state, { x: 4, y: 0 })).toBe(false);
    expect(canPlaceDuckweed(state, { x: 3, y: 1 })).toBe(false);
    expect(canPlaceDuckweed(state, { x: 0, y: 0 })).toBe(false);
  });

  it('放浮萍消耗库存，3 点用完自动换手', () => {
    let state = emptyPlayState();
    state.players[0].duckweed = 5;
    for (const cell of [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }]) {
      const result = applyAction(state, { type: 'placeDuckweed', cell }, rng());
      expect(result.ok).toBe(true);
      state = result.state;
    }
    expect(state.players[0].duckweed).toBe(2);
    expect(state.current).toBe(1);
    expect(state.ap).toBe(3);
    expect(state.turn).toBe(2);
  });

  it('只能跳到友方浮萍上', () => {
    const state = emptyPlayState();
    state.duckweeds.push({ x: 2, y: 0, owner: 0 }, { x: 0, y: 2, owner: 1 });
    expect(canJump(state, { x: 2, y: 0 })).toBe(true);
    expect(canJump(state, { x: 0, y: 0 })).toBe(false);
    expect(canJump(state, { x: 0, y: 2 })).toBe(false);
    expect(canJump(state, { x: 3, y: 0 })).toBe(false);
  });

  it('拆自己的浮萍回库存，拆对手的销毁', () => {
    let state = emptyPlayState();
    state.duckweeds.push({ x: 2, y: 0, owner: 0 }, { x: 0, y: 2, owner: 1 });
    state.players[0].duckweed = 0;

    const own = applyAction(state, { type: 'removeDuckweed', cell: { x: 2, y: 0 } }, rng());
    expect(own.ok).toBe(true);
    expect(own.state.players[0].duckweed).toBe(1);

    state = own.state;
    const enemy = applyAction(state, { type: 'removeDuckweed', cell: { x: 0, y: 2 } }, rng());
    expect(enemy.ok).toBe(true);
    expect(enemy.state.players[0].duckweed).toBe(1);
    expect(enemy.state.duckweeds.some((d) => d.x === 0 && d.y === 2)).toBe(false);
  });

  it('不能拆脚下这块', () => {
    const state = emptyPlayState();
    const result = applyAction(state, { type: 'removeDuckweed', cell: { x: 0, y: 0 } }, rng());
    expect(result.ok).toBe(false);
  });
});

describe('隔板', () => {
  it('要在够得到的格子上，消耗库存', () => {
    const state = emptyPlayState();
    state.players[0].walls = 1;
    const near = edgeKeyOf(1, 0, 'e', 13) as string;
    const far = edgeKeyOf(8, 8, 'e', 13) as string;
    expect(canPlaceWall(state, near)).toBe(true);
    expect(canPlaceWall(state, far)).toBe(false);

    const result = applyAction(state, { type: 'placeWall', key: near }, rng());
    expect(result.ok).toBe(true);
    expect(result.state.partitions).toHaveLength(1);
    expect(result.state.players[0].walls).toBe(0);
  });

  it('同一条边只能有一块', () => {
    const state = emptyPlayState();
    state.players[0].walls = 2;
    const key = edgeKeyOf(1, 0, 'e', 13) as string;
    const placed = applyAction(state, { type: 'placeWall', key }, rng());
    expect(placed.ok).toBe(true);
    expect(canPlaceWall(placed.state, key)).toBe(false);
  });

  it('同一格内可换到任意一条空边', () => {
    const state = emptyPlayState();
    state.players[0].walls = 1;
    const key = edgeKeyOf(1, 0, 'e', 13) as string;
    const placed = applyAction(state, { type: 'placeWall', key }, rng()).state;
    const part = placed.partitions[0];

    expect(canRotateWall(placed, part.id, 's')).toBe(true);
    expect(canRotateWall(placed, part.id, 'w')).toBe(true);
    expect(canRotateWall(placed, part.id, 'n')).toBe(false); // 顶边是棋盘外
    expect(canRotateWall(placed, part.id, 'e')).toBe(false); // 就是原来那条

    const rotated = applyAction(placed, { type: 'rotateWall', id: part.id, side: 's' }, rng());
    expect(rotated.ok).toBe(true);
    expect(rotated.state.partitions[0].side).toBe('s');
  });

  it('拆自己的隔板回库存，拆对手的销毁', () => {
    const state = emptyPlayState();
    state.players[0].walls = 1;
    const key = edgeKeyOf(1, 0, 'e', 13) as string;
    const placed = applyAction(state, { type: 'placeWall', key }, rng()).state;
    const own = applyAction(placed, { type: 'removeWall', id: placed.partitions[0].id }, rng());
    expect(own.ok).toBe(true);
    expect(own.state.players[0].walls).toBe(1);

    const enemyState: GameState = {
      ...emptyPlayState(),
      partitions: [{ id: 9, owner: 1, x: 1, y: 0, side: 'e' }],
    };
    const enemy = applyAction(enemyState, { type: 'removeWall', id: 9 }, rng());
    expect(enemy.ok).toBe(true);
    expect(enemy.state.partitions).toHaveLength(0);
    expect(enemy.state.players[0].walls).toBe(1);
  });

  it('够不到的隔板拆不了', () => {
    const state: GameState = {
      ...emptyPlayState(),
      partitions: [{ id: 5, owner: 1, x: 9, y: 9, side: 'e' }],
    };
    expect(canRemoveWall(state, 5)).toBe(false);
    expect(applyAction(state, { type: 'removeWall', id: 5 }, rng()).ok).toBe(false);
  });
});

describe('射线', () => {
  it('直线命中对手', () => {
    const state = emptyPlayState();
    state.players[1].pos = { x: 4, y: 0 };
    const ray = castRay(state, { x: 0, y: 0 }, 0);
    expect(ray.hit).toBe(true);
    expect(ray.blocked).toBe('player');
  });

  it('隔板挡箭', () => {
    const state: GameState = {
      ...emptyPlayState(),
      players: [
        { ...emptyPlayState().players[0] },
        { ...emptyPlayState().players[1], pos: { x: 4, y: 0 } },
      ],
      partitions: [{ id: 1, owner: 0, x: 1, y: 0, side: 'e' }],
    };
    const ray = castRay(state, { x: 0, y: 0 }, 0);
    expect(ray.hit).toBe(false);
    expect(ray.blocked).toBe('wall');
  });

  it('障碍挡箭', () => {
    const state = emptyPlayState();
    state.players[1].pos = { x: 4, y: 0 };
    state.rocks.push({ x: 2, y: 0, owner: 0 });
    const ray = castRay(state, { x: 0, y: 0 }, 0);
    expect(ray.hit).toBe(false);
    expect(ray.blocked).toBe('rock');
  });

  it('射向棋盘外算脱靶', () => {
    const state = emptyPlayState();
    const ray = castRay(state, { x: 0, y: 0 }, Math.PI);
    expect(ray.hit).toBe(false);
    expect(ray.blocked).toBe('out');
  });

  it('对角方向也能命中', () => {
    const state = emptyPlayState();
    const angle = angleBetween(state.players[0].pos, state.players[1].pos);
    expect(rayWouldHit(state, state.players[0].pos, angle)).toBe(true);
  });
});

describe('对局结果', () => {
  it('命中 4 次击杀对手', () => {
    let state = emptyPlayState();
    state.players[1].pos = { x: 3, y: 0 };
    const angle = angleBetween(state.players[0].pos, state.players[1].pos);
    const roll = mulberry32(5);

    for (let i = 0; i < 4; i += 1) {
      while (state.current !== 0) state = applyAction(state, { type: 'endTurn' }, roll).state;
      const result = applyAction(state, { type: 'shoot', angle }, roll);
      expect(result.ok).toBe(true);
      state = result.state;
      if (state.phase === 'play') state = applyAction(state, { type: 'endTurn' }, roll).state;
    }

    expect(state.phase).toBe('over');
    expect(state.winReason).toBe('kill');
    expect(state.winner).toBe(0);
  });

  it('每回合只能射一箭，换手后恢复', () => {
    const base = emptyPlayState();
    base.players[1].pos = { x: 3, y: 0 };
    const angle = angleBetween(base.players[0].pos, base.players[1].pos);
    const roll = mulberry32(5);

    const first = applyAction(base, { type: 'shoot', angle }, roll);
    expect(first.ok).toBe(true);
    expect(first.state.shotUsed).toBe(true);
    expect(first.state.ap).toBe(2);

    const second = applyAction(first.state, { type: 'shoot', angle }, roll);
    expect(second.ok).toBe(false);

    const handed = applyAction(first.state, { type: 'endTurn' }, roll).state;
    expect(handed.shotUsed).toBe(false);
    expect(handed.current).toBe(1);

    const reply = applyAction(
      handed,
      { type: 'shoot', angle: angleBetween(handed.players[1].pos, handed.players[0].pos) },
      roll,
    );
    expect(reply.ok).toBe(true);
  });

  it('中央 9 格铺满即胜利', () => {
    const base = emptyPlayState();
    const cells: Cell[] = [];
    for (let y = 5; y <= 7; y += 1) {
      for (let x = 5; x <= 7; x += 1) cells.push({ x, y });
    }
    const last = { x: 7, y: 7 };
    const duckweeds = cells
      .filter((cell) => !(cell.x === last.x && cell.y === last.y))
      .map((cell) => ({ ...cell, owner: 0 as const }));

    const state: GameState = {
      ...base,
      players: [
        { ...base.players[0], pos: { x: 6, y: 6 }, duckweed: 1 },
        { ...base.players[1] },
      ],
      duckweeds: [{ x: 0, y: 0, owner: 0 }, ...duckweeds],
    };

    const result = applyAction(state, { type: 'placeDuckweed', cell: last }, rng());
    expect(result.ok).toBe(true);
    expect(result.state.phase).toBe('over');
    expect(result.state.winReason).toBe('center');
    expect(result.state.winner).toBe(0);
  });

  it('回合数用尽按血量 / 命中 / 资源判定', () => {
    const state: GameState = { ...emptyPlayState(), turn: TURN_LIMIT };
    const result = applyAction(state, { type: 'endTurn' }, rng());
    expect(result.state.phase).toBe('over');
    expect(result.state.winReason).toBe('timeout');
    expect(result.state.winner).toBeNull();
  });

  it('中央区就是行 5–7 × 列 5–7', () => {
    expect(isCenterCell({ x: 5, y: 5 }, 13)).toBe(true);
    expect(isCenterCell({ x: 7, y: 7 }, 13)).toBe(true);
    expect(isCenterCell({ x: 4, y: 6 }, 13)).toBe(false);
    expect(isCenterCell({ x: 6, y: 8 }, 13)).toBe(false);
  });
});

describe('电脑', () => {
  it('已经射过一箭就不会再选射击', () => {
    const base = finishSetup(createInitialState(), mulberry32(11));
    const state: GameState = { ...base, current: 1, shotUsed: true, ap: 3 };
    const action = chooseAiAction(state);
    expect(action).not.toBeNull();
    expect(action?.type).not.toBe('shoot');
  });

  it('连续 40 拍都给出合法动作', () => {
    let state = finishSetup(createInitialState(), mulberry32(11));
    const roll = mulberry32(21);

    for (let step = 0; step < 40; step += 1) {
      if (state.phase !== 'play') break;
      if (state.current !== 1) {
        state = applyAction(state, { type: 'endTurn' }, roll).state;
        continue;
      }
      const action = chooseAiAction(state);
      expect(action).not.toBeNull();
      if (!action) break;
      const result = applyAction(state, action, roll);
      expect(result.ok, JSON.stringify(action)).toBe(true);
      state = result.state;
    }

    expect(state.turn).toBeGreaterThan(1);
  });
});
