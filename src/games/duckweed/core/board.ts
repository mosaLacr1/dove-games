/**
 * 棋盘几何：坐标、边界、边的规范键、射线求交。
 * 这里不产生任何状态变更，只做查询。
 */
import type { Cell, Duckweed, GameState, Partition, RayResult, Rock, Side, Vec } from './types';
import { BOARD_SIZE } from './types';

export function keyOf(cell: Cell): string {
  return `${cell.x},${cell.y}`;
}

export function inBounds(c: Cell, size: number = BOARD_SIZE): boolean {
  return c.x >= 0 && c.y >= 0 && c.x < size && c.y < size;
}

export function dist(a: Cell, b: Cell): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function same(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}

export function centerOf(c: Cell): Vec {
  return { x: c.x + 0.5, y: c.y + 0.5 };
}

export function isCenterCell(c: Cell, size: number = BOARD_SIZE): boolean {
  const from = Math.floor((size - 3) / 2);
  const to = from + 2;
  return c.x >= from && c.x <= to && c.y >= from && c.y <= to;
}

/** 格子某一条边对应的规范键；棋盘外沿返回 null。 */
export function edgeKeyOf(x: number, y: number, side: Side, size: number = BOARD_SIZE): string | null {
  switch (side) {
    case 'n':
      return y > 0 ? `H:${x}:${y - 1}` : null;
    case 's':
      return y < size - 1 ? `H:${x}:${y}` : null;
    case 'w':
      return x > 0 ? `V:${x - 1}:${y}` : null;
    case 'e':
      return x < size - 1 ? `V:${x}:${y}` : null;
    default:
      return null;
  }
}

/** 边键 → 共享这条边的两个格子 */
export function edgeCells(key: string): [Cell, Cell] {
  const [kind, sx, sy] = key.split(':');
  const x = Number(sx);
  const y = Number(sy);
  return kind === 'V' ? [{ x, y }, { x: x + 1, y }] : [{ x, y }, { x, y: y + 1 }];
}

/** 边键 → 线段的两个端点（格子坐标） */
export function edgeSegment(key: string): [Vec, Vec] {
  const [kind, sx, sy] = key.split(':');
  const x = Number(sx);
  const y = Number(sy);
  return kind === 'V'
    ? [{ x: x + 1, y }, { x: x + 1, y: y + 1 }]
    : [{ x, y: y + 1 }, { x: x + 1, y: y + 1 }];
}

export function edgeMid(key: string): Vec {
  const [a, b] = edgeSegment(key);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** 隔板放在这条边上时，锚定到离 from 更近的那个格子（旋转时以它为圆心）。 */
export function anchorForEdge(key: string, from: Cell): Cell {
  const [a, b] = edgeCells(key);
  return dist(from, a) <= dist(from, b) ? a : b;
}

/** 已知锚定格与边键，反推是四条边里的哪一条。 */
export function sideOfAnchor(anchor: Cell, key: string, size: number = BOARD_SIZE): Side | null {
  for (const side of ['n', 'e', 's', 'w'] as Side[]) {
    if (edgeKeyOf(anchor.x, anchor.y, side, size) === key) return side;
  }
  return null;
}

export function partitionKey(p: Partition, size: number = BOARD_SIZE): string {
  return edgeKeyOf(p.x, p.y, p.side, size) ?? '';
}

export function wallSet(state: GameState): Set<string> {
  const set = new Set<string>();
  for (const p of state.partitions) {
    const key = partitionKey(p, state.size);
    if (key) set.add(key);
  }
  return set;
}

export function partitionOnEdge(state: GameState, key: string): Partition | undefined {
  return state.partitions.find((p) => partitionKey(p, state.size) === key);
}

export function duckweedAt(state: GameState, cell: Cell): Duckweed | undefined {
  return state.duckweeds.find((d) => d.x === cell.x && d.y === cell.y);
}

export function rockAt(state: GameState, cell: Cell): Rock | undefined {
  return state.rocks.find((r) => r.x === cell.x && r.y === cell.y);
}

export function playerAt(state: GameState, cell: Cell): 0 | 1 | null {
  if (same(state.players[0].pos, cell)) return 0;
  if (same(state.players[1].pos, cell)) return 1;
  return null;
}

export function angleBetween(from: Cell, to: Cell): number {
  const a = centerOf(from);
  const b = centerOf(to);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/**
 * 射线求交（Amanatides–Woo 网格遍历）。
 * - 从发射格中心出发
 * - 穿过隔板边 → 停在边上（blocked: wall）
 * - 进入障碍格 → 停（blocked: rock）
 * - 进入对手格 → 命中（hit）
 * - 出界 → 停（blocked: out）
 */
export function castRay(state: GameState, from: Cell, angle: number): RayResult {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const start = centerOf(from);
  const points: Vec[] = [start];
  const walls = wallSet(state);

  let cx = from.x;
  let cy = from.y;

  const stepX = dirX > 0 ? 1 : dirX < 0 ? -1 : 0;
  const stepY = dirY > 0 ? 1 : dirY < 0 ? -1 : 0;
  const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dirX);
  const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dirY);

  let tMaxX =
    stepX === 0 ? Infinity : (stepX > 0 ? cx + 1 - start.x : start.x - cx) / Math.abs(dirX);
  let tMaxY =
    stepY === 0 ? Infinity : (stepY > 0 ? cy + 1 - start.y : start.y - cy) / Math.abs(dirY);

  const stop = (blocked: BlockKindLocal): RayResult =>
    blocked === 'player'
      ? { points, hit: true, blocked }
      : { points, hit: false, blocked };

  for (let guard = 0; guard < 96; guard += 1) {
    if (tMaxX === Infinity && tMaxY === Infinity) break;

    if (tMaxX < tMaxY) {
      const t = tMaxX;
      const point = { x: start.x + dirX * t, y: start.y + dirY * t };
      const nx = cx + stepX;
      points.push(point);

      if (nx < 0 || nx >= state.size) return stop('out');

      const key = `V:${Math.min(cx, nx)}:${cy}`;
      if (walls.has(key)) return stop('wall');

      cx = nx;
      tMaxX += tDeltaX;

      const kind = blockKindAt(state, cx, cy);
      if (kind) return stop(kind);
    } else {
      const t = tMaxY;
      const point = { x: start.x + dirX * t, y: start.y + dirY * t };
      const ny = cy + stepY;
      points.push(point);

      if (ny < 0 || ny >= state.size) return stop('out');

      const key = `H:${cx}:${Math.min(cy, ny)}`;
      if (walls.has(key)) return stop('wall');

      cy = ny;
      tMaxY += tDeltaY;

      const kind = blockKindAt(state, cx, cy);
      if (kind) return stop(kind);
    }
  }

  return { points, hit: false, blocked: null };
}

type BlockKindLocal = 'wall' | 'rock' | 'player' | 'out';

function blockKindAt(state: GameState, x: number, y: number): BlockKindLocal | null {
  if (x < 0 || y < 0 || x >= state.size || y >= state.size) return 'out';
  const cell = { x, y };
  if (state.rocks.some((r) => r.x === x && r.y === y)) return 'rock';
  if (same(state.players[0].pos, cell) || same(state.players[1].pos, cell)) return 'player';
  return null;
}

/** 这个方向上射击是否能打到对手（不考虑散布，用于 AI 与提示）。 */
export function rayWouldHit(state: GameState, from: Cell, angle: number): boolean {
  return castRay(state, from, angle).hit;
}

/** 中央 3×3 里属于某个玩家的浮萍数量。 */
export function centerCount(state: GameState, owner: 0 | 1): number {
  return state.duckweeds.filter((d) => d.owner === owner && isCenterCell(d, state.size)).length;
}

/** 给出所有候选格子（用于 UI 高亮/点击映射）。 */
export function allCells(size: number = BOARD_SIZE): Cell[] {
  const cells: Cell[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) cells.push({ x, y });
  }
  return cells;
}

/** 棋盘内所有可放置隔板的内边。 */
export function allEdges(size: number = BOARD_SIZE): string[] {
  const keys: string[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size - 1; x += 1) keys.push(`V:${x}:${y}`);
  }
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size; x += 1) keys.push(`H:${x}:${y}`);
  }
  return keys;
}
