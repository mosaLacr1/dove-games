/**
 * 溢出！· 电脑对手。
 * 思路：每个可选的平移打一个分（挤掉对手的块最划算，挤掉自己的最亏），
 * 分数不高时才考虑「无法推动的方块」——护住自己边界上的块，或者收回来腾出被锁的线。
 */
import {
  blockCount,
  canShift,
  coord,
  immovableCell,
  idx,
  lineHasImmovable,
  lineIndexes,
} from './rules';
import type { Action, Dir, GameState, Line, Seat } from './types';
import { SIZE } from './types';

const LINES: Line[] = ['row', 'col'];
const DIRS: Dir[] = [-1, 1];

function eachCell(fn: (x: number, y: number, i: number) => void) {
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) fn(x, y, idx(x, y));
  }
}

function findGrayInLine(state: GameState, line: Line, index: number): { x: number; y: number } | null {
  for (const i of lineIndexes(line, index)) {
    if (state.cells[i] === null) return coord(i);
  }
  return null;
}

function anyGray(state: GameState): { x: number; y: number } | null {
  let found: { x: number; y: number } | null = null;
  eachCell((x, y, i) => {
    if (!found && state.cells[i] === null) found = { x, y };
  });
  return found;
}

/** 一块在边界上的方块会被哪一次平移挤掉 */
function killMovesFor(x: number, y: number): Array<{ line: Line; index: number; dir: Dir }> {
  const out: Array<{ line: Line; index: number; dir: Dir }> = [];
  if (x === 0) out.push({ line: 'row', index: y, dir: -1 });
  if (x === SIZE - 1) out.push({ line: 'row', index: y, dir: 1 });
  if (y === 0) out.push({ line: 'col', index: x, dir: -1 });
  if (y === SIZE - 1) out.push({ line: 'col', index: x, dir: 1 });
  return out;
}

function scoreShift(state: GameState, seat: Seat, line: Line, index: number, dir: Dir, rng: () => number): number {
  const cells = lineIndexes(line, index);
  const fromPos = dir === -1 ? 0 : SIZE - 1;
  const outgoing = state.cells[cells[fromPos]];
  let score = 0;

  if (outgoing && outgoing.kind === 'block') {
    if (outgoing.owner === seat.id) {
      score -= 22;
    } else {
      const left = blockCount(state, outgoing.owner);
      score += 12 + (left <= 3 ? 8 : 0);
    }
  }

  // 推完之后新暴露在出口的方块：对手的 +2（下一手能挤掉），自己的 −2
  const exposed = state.cells[cells[dir === -1 ? 1 : SIZE - 2]];
  if (exposed && exposed.kind === 'block') {
    score += exposed.owner === seat.id ? -3 : 3;
  }

  score += rng() * 0.4;
  return score;
}

/** 如果这条线没被自己的方块锁住，最好的一推值多少分 */
function unlockedLineScore(state: GameState, seat: Seat, line: Line, index: number): number {
  if (lineHasImmovable(state, line, index)) return 0;
  let best = 0;
  for (const dir of DIRS) {
    const cells = lineIndexes(line, index);
    const outgoing = state.cells[cells[dir === -1 ? 0 : SIZE - 1]];
    if (outgoing && outgoing.kind === 'block' && outgoing.owner !== seat.id) {
      const left = blockCount(state, outgoing.owner);
      best = Math.max(best, 12 + (left <= 3 ? 8 : 0));
    }
  }
  return best;
}

function threatenedValue(state: GameState, seat: Seat): Array<{ line: Line; index: number; value: number }> {
  const threats: Array<{ line: Line; index: number; value: number }> = [];
  const seen = new Set<string>();

  eachCell((x, y, i) => {
    const cell = state.cells[i];
    if (!cell || cell.kind !== 'block' || cell.owner !== seat.id) return;
    for (const kill of killMovesFor(x, y)) {
      if (lineHasImmovable(state, kill.line, kill.index)) continue;
      const key = `${kill.line}:${kill.index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const inLine = lineIndexes(kill.line, kill.index).filter((j) => {
        const c = state.cells[j];
        return c && c.kind === 'block' && c.owner === seat.id;
      }).length;
      threats.push({ ...kill, value: inLine });
    }
  });

  return threats.sort((a, b) => b.value - a.value);
}

export function chooseAiAction(state: GameState, rng: () => number): Action | null {
  if (state.phase === 'over') return null;
  const seat = state.seats[state.current];

  if (state.phase === 'setup') {
    const empty: Array<{ x: number; y: number }> = [];
    eachCell((x, y, i) => {
      const isCenter = x === 3 && y === 3;
      if (!isCenter && state.cells[i] === null) empty.push({ x, y });
    });
    if (empty.length === 0) return null;
    const pick = empty[Math.floor(rng() * empty.length)];
    return { type: 'placeBlock', x: pick.x, y: pick.y };
  }

  /* ---------------- 行动阶段 ---------------- */

  let bestShift: { action: Action; score: number } | null = null;
  for (const line of LINES) {
    for (let index = 0; index < SIZE; index += 1) {
      for (const dir of DIRS) {
        if (!canShift(state, line, index, dir).ok) continue;
        const score = scoreShift(state, seat, line, index, dir, rng);
        if (!bestShift || score > bestShift.score) {
          bestShift = { action: { type: 'shift', line, index, dir }, score };
        }
      }
    }
  }

  let immovable: { action: Action; score: number } | null = null;

  if (seat.inHand) {
    // 只有在没什么好推的时候，才花一回合去护住边界上的块
    if (!bestShift || bestShift.score < 6) {
      for (const threat of threatenedValue(state, seat)) {
        if (threat.value < 3) continue;
        const spot = findGrayInLine(state, threat.line, threat.index);
        if (spot) {
          immovable = {
            action: { type: 'placeImmovable', x: spot.x, y: spot.y },
            score: 10 + Math.min(threat.value, 4) * 2,
          };
          break;
        }
      }
    }
  } else {
    const at = immovableCell(state, seat.id);
    if (at !== null) {
      const { x, y } = coord(at);
      const gain = Math.max(unlockedLineScore(state, seat, 'row', y), unlockedLineScore(state, seat, 'col', x));
      if (gain > 15) {
        immovable = { action: { type: 'takeImmovable' }, score: gain + 1 };
      }
    }
  }

  if (immovable && (!bestShift || immovable.score > bestShift.score)) return immovable.action;
  if (bestShift) return bestShift.action;

  if (seat.inHand) {
    const spot = anyGray(state);
    if (spot) return { type: 'placeImmovable', x: spot.x, y: spot.y };
  }
  if (immovableCell(state, seat.id) !== null) return { type: 'takeImmovable' };
  return null;
}
