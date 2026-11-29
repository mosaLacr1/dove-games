/**
 * 浮萍棋 · 规则引擎。
 * 全部是纯函数：输入状态 + 动作 → 新状态。界面和 AI 都只通过这里改状态。
 */
import {
  anchorForEdge,
  castRay,
  dist,
  duckweedAt,
  edgeKeyOf,
  inBounds,
  isCenterCell,
  partitionKey,
  partitionOnEdge,
  rockAt,
  same,
  sideOfAnchor,
} from './board';
import type { Action, ActionResult, Cell, GameState, PlayerIndex, Rng, Shot, Side } from './types';
import {
  AP_PER_TURN,
  BOARD_SIZE,
  DUCKWEED_CAP,
  HOME_ROWS,
  HP_MAX,
  REACH,
  ROCKS_PER_PLAYER,
  SPREAD_RAD,
  TURN_LIMIT,
  WALLS_ON_BOARD_MAX,
  WALL_HAND_CAP,
} from './types';

export const SIDES: Side[] = ['n', 'e', 's', 'w'];

/** 每回合最多射一箭 */
export const SHOTS_PER_TURN = 1;

export function other(who: PlayerIndex): PlayerIndex {
  return who === 0 ? 1 : 0;
}

/* ============================== 开局 ============================== */

export function createInitialState(): GameState {
  const last = BOARD_SIZE - 1;
  return {
    size: BOARD_SIZE,
    players: [
      { index: 0, name: '你', pos: { x: 0, y: 0 }, hp: HP_MAX, duckweed: 0, walls: 1, hits: 0 },
      { index: 1, name: '电脑', pos: { x: last, y: last }, hp: HP_MAX, duckweed: 0, walls: 1, hits: 0 },
    ],
    duckweeds: [
      { x: 0, y: 0, owner: 0 },
      { x: last, y: last, owner: 1 },
    ],
    rocks: [],
    partitions: [],
    current: 0,
    ap: AP_PER_TURN,
    shotUsed: false,
    turn: 1,
    phase: 'setup',
    winner: null,
    winReason: null,
    lastShot: null,
    log: [],
  };
}

/** 自己半场：离自己底线 6 行。 */
export function homeRange(who: PlayerIndex, size: number = BOARD_SIZE): { from: number; to: number } {
  return who === 0 ? { from: 0, to: HOME_ROWS - 1 } : { from: size - HOME_ROWS, to: size - 1 };
}

export function rocksOf(state: GameState, who: PlayerIndex): number {
  return state.rocks.filter((r) => r.owner === who).length;
}

export function canPlaceSetupRock(state: GameState, cell: Cell, who: PlayerIndex = 0): boolean {
  if (state.phase !== 'setup') return false;
  if (rocksOf(state, who) >= ROCKS_PER_PLAYER) return false;
  const { from, to } = homeRange(who, state.size);
  if (cell.y < from || cell.y > to) return false;
  if (isCenterCell(cell, state.size)) return false;
  if (same(cell, state.players[who].pos)) return false;
  if (state.rocks.some((r) => same(r, cell))) return false;
  if (state.duckweeds.some((d) => same(d, cell))) return false;
  return true;
}

export function placeSetupRock(state: GameState, cell: Cell, who: PlayerIndex = 0): GameState | null {
  if (!canPlaceSetupRock(state, cell, who)) return null;
  return { ...state, rocks: [...state.rocks, { x: cell.x, y: cell.y, owner: who }] };
}

/** 电脑在自己的半场随机摆 5 块石头。 */
export function autoSetupRocks(state: GameState, who: PlayerIndex, rng: Rng): GameState {
  let next = state;
  let guard = 0;
  while (rocksOf(next, who) < ROCKS_PER_PLAYER && guard < 500) {
    guard += 1;
    const { from, to } = homeRange(who, next.size);
    const cell = {
      x: Math.floor(rng() * next.size),
      y: from + Math.floor(rng() * (to - from + 1)),
    };
    const placed = placeSetupRock(next, cell, who);
    if (placed) next = placed;
  }
  return next;
}

export function finishSetup(state: GameState, rng: Rng): GameState {
  const withRocks = autoSetupRocks(state, 1, rng);
  return {
    ...withRocks,
    phase: 'play',
    current: 0,
    ap: AP_PER_TURN,
    shotUsed: false,
    turn: 1,
    log: ['开局：你先行。', ...withRocks.log].slice(0, 40),
  };
}

/* ============================== 校验 ============================== */

export function currentOf(state: GameState) {
  return state.players[state.current];
}

function occupiedByFoe(state: GameState, cell: Cell): boolean {
  return same(state.players[other(state.current)].pos, cell);
}

export function canPlaceDuckweed(state: GameState, cell: Cell): boolean {
  if (state.phase !== 'play' || state.ap <= 0) return false;
  const me = currentOf(state);
  if (me.duckweed <= 0) return false;
  if (!inBounds(cell, state.size)) return false;
  if (dist(me.pos, cell) > REACH) return false;
  if (duckweedAt(state, cell) || rockAt(state, cell)) return false;
  if (occupiedByFoe(state, cell)) return false;
  return true;
}

export function canRemoveDuckweed(state: GameState, cell: Cell): boolean {
  if (state.phase !== 'play' || state.ap <= 0) return false;
  const me = currentOf(state);
  if (!duckweedAt(state, cell)) return false;
  if (same(me.pos, cell)) return false;
  return dist(me.pos, cell) <= REACH;
}

export function canJump(state: GameState, cell: Cell): boolean {
  if (state.phase !== 'play' || state.ap <= 0) return false;
  const me = currentOf(state);
  const weed = duckweedAt(state, cell);
  if (!weed || weed.owner !== state.current) return false;
  if (same(me.pos, cell)) return false;
  return dist(me.pos, cell) <= REACH;
}

export function canShoot(state: GameState): boolean {
  return state.phase === 'play' && state.ap > 0 && !state.shotUsed;
}

export function isLegalEdgeKey(key: string, size: number = BOARD_SIZE): boolean {
  const parts = key.split(':');
  if (parts.length !== 3) return false;
  const [kind, sx, sy] = parts;
  const x = Number(sx);
  const y = Number(sy);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (kind === 'V') return x >= 0 && x < size - 1 && y >= 0 && y < size;
  if (kind === 'H') return x >= 0 && x < size && y >= 0 && y < size - 1;
  return false;
}

export function wallCountOf(state: GameState, who: PlayerIndex): number {
  return state.partitions.filter((p) => p.owner === who).length;
}

export function canPlaceWall(state: GameState, key: string): boolean {
  if (state.phase !== 'play' || state.ap <= 0) return false;
  const me = currentOf(state);
  if (me.walls <= 0) return false;
  if (wallCountOf(state, state.current) >= WALLS_ON_BOARD_MAX) return false;
  if (!isLegalEdgeKey(key, state.size)) return false;
  if (partitionOnEdge(state, key)) return false;
  const anchor = anchorForEdge(key, me.pos);
  return dist(me.pos, anchor) <= REACH;
}

export function canRemoveWall(state: GameState, id: number): boolean {
  if (state.phase !== 'play' || state.ap <= 0) return false;
  const me = currentOf(state);
  const part = state.partitions.find((p) => p.id === id);
  if (!part) return false;
  return dist(me.pos, part) <= REACH;
}

export function canRotateWall(state: GameState, id: number, side: Side): boolean {
  if (state.phase !== 'play' || state.ap <= 0) return false;
  const me = currentOf(state);
  const part = state.partitions.find((p) => p.id === id);
  if (!part || part.owner !== state.current) return false;
  if (dist(me.pos, part) > REACH) return false;
  const key = edgeKeyOf(part.x, part.y, side, state.size);
  if (!key) return false;
  if (key === partitionKey(part, state.size)) return false;
  return !partitionOnEdge(state, key);
}

/** UI 用：所有当前可放的隔板边 */
export function legalWallKeys(state: GameState): string[] {
  if (state.phase !== 'play' || state.ap <= 0) return [];
  const me = currentOf(state);
  if (me.walls <= 0) return [];
  if (wallCountOf(state, state.current) >= WALLS_ON_BOARD_MAX) return [];
  const keys: string[] = [];
  const x0 = Math.max(0, me.pos.x - REACH);
  const x1 = Math.min(state.size - 1, me.pos.x + REACH);
  const y0 = Math.max(0, me.pos.y - REACH);
  const y1 = Math.min(state.size - 1, me.pos.y + REACH);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      for (const side of SIDES) {
        const key = edgeKeyOf(x, y, side, state.size);
        if (key && canPlaceWall(state, key)) keys.push(key);
      }
    }
  }
  return [...new Set(keys)];
}

/* ============================== 执行 ============================== */

function clone(state: GameState): GameState {
  return {
    ...state,
    players: [{ ...state.players[0] }, { ...state.players[1] }],
    duckweeds: state.duckweeds.map((d) => ({ ...d })),
    rocks: state.rocks.map((r) => ({ ...r })),
    partitions: state.partitions.map((p) => ({ ...p })),
    log: [...state.log],
  };
}

function log(state: GameState, message: string) {
  state.log = [message, ...state.log].slice(0, 40);
}

function fail(state: GameState, reason: string): ActionResult {
  return { ok: false, state, reason };
}

function settle(state: GameState): GameState {
  if (state.phase !== 'play') return state;
  const [a, b] = state.players;

  if (a.hp <= 0 || b.hp <= 0) {
    const winner: PlayerIndex = a.hp <= 0 ? 1 : 0;
    state.phase = 'over';
    state.winner = winner;
    state.winReason = 'kill';
    log(state, `${state.players[winner].name} 击杀了对手`);
    return state;
  }

  if (countCenter(state, 0) === 9) {
    state.phase = 'over';
    state.winner = 0;
    state.winReason = 'center';
    log(state, '你 用浮萍铺满了中央 9 格');
    return state;
  }
  if (countCenter(state, 1) === 9) {
    state.phase = 'over';
    state.winner = 1;
    state.winReason = 'center';
    log(state, '电脑 用浮萍铺满了中央 9 格');
    return state;
  }

  return state;
}

function countCenter(state: GameState, who: PlayerIndex): number {
  return state.duckweeds.filter((d) => d.owner === who && isCenterCell(d, state.size)).length;
}

function endTurn(state: GameState): GameState {
  const next: GameState = {
    ...state,
    current: other(state.current),
    ap: AP_PER_TURN,
    shotUsed: false,
    turn: state.turn + 1,
  };

  if (next.turn > TURN_LIMIT) {
    const [a, b] = next.players;
    const score = (p: (typeof a)) => p.hits * 1000 + (p.duckweed + p.walls);
    let winner: PlayerIndex | null;
    if (a.hp !== b.hp) winner = a.hp > b.hp ? 0 : 1;
    else if (a.hits !== b.hits) winner = a.hits > b.hits ? 0 : 1;
    else if (score(a) !== score(b)) winner = score(a) > score(b) ? 0 : 1;
    else winner = null;
    return {
      ...next,
      phase: 'over',
      winner,
      winReason: 'timeout',
      log: ['回合数用尽，按血量 / 命中 / 资源判定。', ...next.log].slice(0, 40),
    };
  }

  return next;
}

export function applyAction(state: GameState, action: Action, rng: Rng): ActionResult {
  if (state.phase === 'over') return fail(state, '对局已经结束');
  if (state.phase === 'setup') return fail(state, '先摆完障碍物');

  if (action.type === 'endTurn') {
    return { ok: true, state: endTurn(state) };
  }

  if (state.ap <= 0) return fail(state, '行动点用完了');

  const next = clone(state);
  const me = next.players[next.current];
  const foe = next.players[other(next.current)];
  let shot: Shot | undefined;

  switch (action.type) {
    case 'placeDuckweed': {
      if (!canPlaceDuckweed(state, action.cell)) return fail(state, '这里不能放浮萍');
      next.duckweeds.push({ ...action.cell, owner: next.current });
      me.duckweed -= 1;
      log(next, `${me.name} 放下浮萍 (${action.cell.x},${action.cell.y})`);
      break;
    }
    case 'removeDuckweed': {
      if (!canRemoveDuckweed(state, action.cell)) return fail(state, '这里不能拆浮萍');
      const target = duckweedAt(state, action.cell);
      if (!target) return fail(state, '这里没有浮萍');
      next.duckweeds = next.duckweeds.filter((d) => !same(d, action.cell));
      if (target.owner === next.current) {
        me.duckweed = Math.min(DUCKWEED_CAP, me.duckweed + 1);
        log(next, `${me.name} 收回了自己的浮萍`);
      } else {
        log(next, `${me.name} 拆掉了对手的浮萍`);
      }
      break;
    }
    case 'jump': {
      if (!canJump(state, action.cell)) return fail(state, '跳不到那里');
      me.pos = { ...action.cell };
      log(next, `${me.name} 跳到了 (${action.cell.x},${action.cell.y})`);
      break;
    }
    case 'shoot': {
      if (!Number.isFinite(action.angle)) return fail(state, '射击方向不合法');
      if (state.shotUsed) return fail(state, '每回合只能射一箭');
      const actual = action.angle + (rng() * 2 - 1) * SPREAD_RAD;
      const ray = castRay(next, me.pos, actual);
      shot = {
        from: { ...me.pos },
        angle: action.angle,
        actual,
        points: ray.points,
        hit: ray.hit,
        blocked: ray.blocked,
      };
      next.lastShot = shot;
      next.shotUsed = true;
      if (ray.hit) {
        foe.hp -= 1;
        me.hits += 1;
        log(next, `${me.name} 命中！对手还剩 ${Math.max(0, foe.hp)} 点`);
      } else {
        log(next, `${me.name} 射空了一箭`);
      }
      break;
    }
    case 'placeWall': {
      if (!canPlaceWall(state, action.key)) return fail(state, '这里不能放隔板');
      const anchor = anchorForEdge(action.key, me.pos);
      const side = sideOfAnchor(anchor, action.key, state.size);
      if (!side) return fail(state, '隔板方向不合法');
      const id = next.partitions.reduce((max, p) => Math.max(max, p.id), 0) + 1;
      next.partitions.push({ id, owner: next.current, x: anchor.x, y: anchor.y, side });
      me.walls -= 1;
      log(next, `${me.name} 立起一块隔板`);
      break;
    }
    case 'removeWall': {
      if (!canRemoveWall(state, action.id)) return fail(state, '够不到这块隔板');
      const part = state.partitions.find((p) => p.id === action.id);
      if (!part) return fail(state, '没有这块隔板');
      next.partitions = next.partitions.filter((p) => p.id !== action.id);
      if (part.owner === next.current) {
        me.walls = Math.min(WALL_HAND_CAP, me.walls + 1);
        log(next, `${me.name} 拆回了自己的隔板`);
      } else {
        log(next, `${me.name} 拆掉了对手的隔板`);
      }
      break;
    }
    case 'rotateWall': {
      if (!canRotateWall(state, action.id, action.side)) return fail(state, '这里不能转向');
      const part = next.partitions.find((p) => p.id === action.id);
      if (!part) return fail(state, '没有这块隔板');
      part.side = action.side;
      log(next, `${me.name} 转动了一块隔板`);
      break;
    }
    case 'buyDuckweed': {
      me.duckweed = Math.min(DUCKWEED_CAP, me.duckweed + 3);
      log(next, `${me.name} 取了 3 块浮萍`);
      break;
    }
    case 'buyWall': {
      me.walls = Math.min(WALL_HAND_CAP, me.walls + 1);
      log(next, `${me.name} 取了 1 块隔板`);
      break;
    }
    default:
      return fail(state, '未知动作');
  }

  next.ap -= 1;
  const settled = settle(next);
  const finalState = settled.phase === 'play' && settled.ap <= 0 ? endTurn(settled) : settled;
  return shot ? { ok: true, state: finalState, shot } : { ok: true, state: finalState };
}

/** 供 AI / UI 参考：某格在中央区的坐标文字 */
export function cellLabel(cell: Cell): string {
  return `(${cell.x},${cell.y})`;
}

/** 供测试：直接构造一个已经开局的空棋盘 */
export function emptyPlayState(): GameState {
  const base = createInitialState();
  return { ...base, phase: 'play', ap: AP_PER_TURN };
}
