/**
 * 溢出！· 规则引擎（纯函数）。
 *
 * 已确认的口径：
 * - 7×7，中央 (3,3) 开局为灰色，玩家轮流放块直到除中央外填满
 * - 每回合做一件事：平移一行/列，或放置/收回自己的「无法推动的方块」
 * - 含无法推动方块的整行和整列都不能平移
 * - 不能做上一步操作的逆向操作（同一条线、相反方向）
 * - 无法推动的方块不算颜色方块，淘汰只看普通方块
 * - 场上普通方块为 0 即出局，最后一人获胜
 */
import type { Action, ActionResult, Block, Cell, Dir, GameState, Line, Seat } from './types';
import { CENTER, MAX_PLAYERS, SEAT_TONES, SIZE } from './types';

export function idx(x: number, y: number): number {
  return y * SIZE + x;
}

export function coord(i: number): { x: number; y: number } {
  return { x: i % SIZE, y: Math.floor(i / SIZE) };
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE;
}

export function isCenter(x: number, y: number): boolean {
  return x === CENTER && y === CENTER;
}

export function seatName(state: GameState, seatId: number): string {
  return state.seats[seatId]?.name ?? '?';
}

export function createGame(playerCount: number, aiSeats: boolean[], firstSeat = 0): GameState {
  const count = Math.min(MAX_PLAYERS, Math.max(2, playerCount));
  const seats: Seat[] = [];
  for (let i = 0; i < count; i += 1) {
    const isAI = i === 0 ? false : Boolean(aiSeats[i]);
    seats.push({
      id: i,
      name: i === 0 ? '你' : isAI ? `电脑 ${i}` : `玩家 ${i + 1}`,
      isAI,
      alive: true,
      inHand: true,
      tone: SEAT_TONES[i],
    });
  }
  return {
    size: SIZE,
    cells: Array.from({ length: SIZE * SIZE }, () => null),
    seats,
    current: firstSeat % count,
    phase: 'setup',
    lastAction: null,
    winner: null,
    turn: 1,
    nextId: 1,
    log: ['开局：轮流放块，直到除中央外填满。'],
  };
}

/* ============================== 查询 ============================== */

export function lineIndexes(line: Line, index: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < SIZE; i += 1) {
    out.push(line === 'row' ? idx(i, index) : idx(index, i));
  }
  return out;
}

export function lineOf(x: number, y: number): { line: Line; index: number }[] {
  return [
    { line: 'row', index: y },
    { line: 'col', index: x },
  ];
}

export function lineHasImmovable(state: GameState, line: Line, index: number): boolean {
  return lineIndexes(line, index).some((i) => state.cells[i]?.kind === 'immovable');
}

/** 某一方场上还有几块普通方块 */
export function blockCount(state: GameState, seatId: number): number {
  return state.cells.filter((c) => c && c.kind === 'block' && c.owner === seatId).length;
}

export function aliveSeats(state: GameState): Seat[] {
  return state.seats.filter((s) => s.alive);
}

export function immovableCell(state: GameState, seatId: number): number | null {
  const i = state.cells.findIndex((c) => c && c.kind === 'immovable' && c.owner === seatId);
  return i >= 0 ? i : null;
}

export function isInverseOfLast(state: GameState, line: Line, index: number, dir: Dir): boolean {
  const last = state.lastAction;
  if (!last || last.type !== 'shift') return false;
  return last.line === line && last.index === index && last.dir === -dir;
}

/* ============================== 校验 ============================== */

export function canPlaceBlock(state: GameState, x: number, y: number): boolean {
  if (state.phase !== 'setup') return false;
  if (!inBounds(x, y)) return false;
  if (isCenter(x, y)) return false;
  return state.cells[idx(x, y)] === null;
}

export function canShift(
  state: GameState,
  line: Line,
  index: number,
  dir: Dir,
): { ok: boolean; reason?: string } {
  if (state.phase !== 'play') return { ok: false, reason: '还没开始行动' };
  if (index < 0 || index >= SIZE) return { ok: false, reason: '没有这条线' };
  if (lineHasImmovable(state, line, index)) {
    return { ok: false, reason: '这条线被无法推动的方块锁住了' };
  }
  if (isInverseOfLast(state, line, index, dir)) {
    return { ok: false, reason: '不能立刻撤销上一步' };
  }
  return { ok: true };
}

export function canPlaceImmovable(state: GameState, x: number, y: number): { ok: boolean; reason?: string } {
  if (state.phase !== 'play') return { ok: false, reason: '还没开始行动' };
  const seat = state.seats[state.current];
  if (!seat.inHand) return { ok: false, reason: '方块已经在你场上了' };
  if (!inBounds(x, y)) return { ok: false, reason: '越界了' };
  if (state.cells[idx(x, y)] !== null) return { ok: false, reason: '只能放在灰色格子上' };
  return { ok: true };
}

export function canTakeImmovable(state: GameState): { ok: boolean; reason?: string } {
  if (state.phase !== 'play') return { ok: false, reason: '还没开始行动' };
  const seat = state.seats[state.current];
  if (seat.inHand) return { ok: false, reason: '方块还在你手里' };
  return { ok: true };
}

/* ============================== 执行 ============================== */

function clone(state: GameState): GameState {
  return {
    ...state,
    cells: state.cells.map((c) => (c ? { ...c } : null)),
    seats: state.seats.map((s) => ({ ...s })),
    log: [...state.log],
  };
}

function log(state: GameState, message: string) {
  state.log = [message, ...state.log].slice(0, 60);
}

function nextAliveFrom(state: GameState, from: number): number {
  for (let step = 1; step <= state.seats.length; step += 1) {
    const candidate = (from + step) % state.seats.length;
    if (state.seats[candidate].alive) return candidate;
  }
  return from;
}

function shiftCells(state: GameState, line: Line, index: number, dir: Dir): Cell {
  const cells = lineIndexes(line, index);
  const from = dir === -1 ? 0 : SIZE - 1;
  const removed = state.cells[cells[from]];

  if (dir === -1) {
    for (let i = 0; i < SIZE - 1; i += 1) {
      state.cells[cells[i]] = state.cells[cells[i + 1]];
    }
  } else {
    for (let i = SIZE - 1; i > 0; i -= 1) {
      state.cells[cells[i]] = state.cells[cells[i - 1]];
    }
  }
  state.cells[cells[dir === -1 ? SIZE - 1 : 0]] = null;
  return removed;
}

function afterAction(state: GameState): GameState {
  if (state.phase === 'play') {
    for (const seat of state.seats) {
      if (!seat.alive) continue;
      if (blockCount(state, seat.id) === 0) {
        seat.alive = false;
        seat.inHand = false;
        state.cells = state.cells.map((c) =>
          c && c.kind === 'immovable' && c.owner === seat.id ? null : c,
        );
        log(state, `${seat.name} 的方块全部被挤出，出局`);
      }
    }

    const alive = aliveSeats(state);
    if (alive.length <= 1) {
      state.phase = 'over';
      state.winner = alive.length === 1 ? alive[0].id : null;
      log(state, alive.length === 1 ? `${alive[0].name} 获胜` : '场上无人，判平');
      return state;
    }
  }

  state.current = nextAliveFrom(state, state.current);
  state.turn += 1;
  return state;
}

export function applyAction(state: GameState, action: Action): ActionResult {
  if (state.phase === 'over') return { ok: false, state, reason: '对局已经结束' };

  const next = clone(state);
  const actor = next.seats[next.current];

  switch (action.type) {
    case 'placeBlock': {
      if (!canPlaceBlock(next, action.x, action.y)) {
        return { ok: false, state, reason: '这里不能放方块' };
      }
      next.cells[idx(action.x, action.y)] = { id: next.nextId, owner: actor.id, kind: 'block' };
      next.nextId += 1;
      next.lastAction = action;
      const filled = next.cells.filter((c) => c !== null).length;
      if (filled >= SIZE * SIZE - 1) {
        next.phase = 'play';
        next.current = nextAliveFrom(next, next.current);
        next.turn += 1;
        log(next, '棋盘填满，开始推挤');
        return { ok: true, state: next };
      }
      break;
    }
    case 'shift': {
      const check = canShift(next, action.line, action.index, action.dir);
      if (!check.ok) return { ok: false, state, reason: check.reason };
      const removed = shiftCells(next, action.line, action.index, action.dir);
      next.lastAction = action;
      const where = action.line === 'row' ? `第 ${action.index + 1} 行` : `第 ${action.index + 1} 列`;
      const arrow =
        action.dir === -1 ? (action.line === 'row' ? '向左' : '向上') : action.line === 'row' ? '向右' : '向下';
      log(next, `${actor.name} 把${where}${arrow}推了一格`);

      const edgePos = action.dir === -1 ? 0 : SIZE - 1;
      const edgeCell = coord(lineIndexes(action.line, action.index)[edgePos]);
      const event = removed ? { block: removed, x: edgeCell.x, y: edgeCell.y } : undefined;

      const settled = afterAction(next);
      return { ok: true, state: settled, removed: event };
    }
    case 'placeImmovable': {
      const check = canPlaceImmovable(next, action.x, action.y);
      if (!check.ok) return { ok: false, state, reason: check.reason };
      next.cells[idx(action.x, action.y)] = { id: next.nextId, owner: actor.id, kind: 'immovable' };
      next.nextId += 1;
      actor.inHand = false;
      next.lastAction = action;
      log(next, `${actor.name} 放下无法推动的方块 (${action.x},${action.y})`);
      return { ok: true, state: afterAction(next) };
    }
    case 'takeImmovable': {
      const check = canTakeImmovable(next);
      if (!check.ok) return { ok: false, state, reason: check.reason };
      const cell = immovableCell(next, actor.id);
      if (cell === null) return { ok: false, state, reason: '场上没有你的方块' };
      next.cells[cell] = null;
      actor.inHand = true;
      next.lastAction = action;
      log(next, `${actor.name} 收回了无法推动的方块`);
      return { ok: true, state: afterAction(next) };
    }
    default:
      return { ok: false, state, reason: '未知操作' };
  }

  next.lastAction = action;
  return { ok: true, state: afterAction(next) };
}

/** 开局一键随机填满剩余格子（人数均分轮转）。 */
export function fillRemaining(state: GameState, rng: () => number): GameState {
  let next = state;
  let guard = 0;
  while (next.phase === 'setup' && guard < 200) {
    guard += 1;
    const empty: number[] = [];
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if (canPlaceBlock(next, x, y)) empty.push(idx(x, y));
      }
    }
    if (empty.length === 0) break;
    const pick = empty[Math.floor(rng() * empty.length)];
    const { x, y } = coord(pick);
    const result = applyAction(next, { type: 'placeBlock', x, y });
    if (!result.ok) break;
    next = result.state;
  }
  return next;
}

/** 给 UI 用：一条线在某个方向是否可推、为什么不行 */
export function lineStatus(state: GameState, line: Line, index: number, dir: Dir): {
  ok: boolean;
  reason?: string;
} {
  return canShift(state, line, index, dir);
}

/** 给 AI / UI 用：这条线当前会不会被锁 */
export function lockedLines(state: GameState): { rows: boolean[]; cols: boolean[] } {
  const rows = Array.from({ length: SIZE }, (_, i) => lineHasImmovable(state, 'row', i));
  const cols = Array.from({ length: SIZE }, (_, i) => lineHasImmovable(state, 'col', i));
  return { rows, cols };
}

export function blockAt(state: GameState, x: number, y: number): Block | null {
  return state.cells[idx(x, y)];
}
