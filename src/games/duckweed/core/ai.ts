/**
 * 电脑对手：回合内一次选一个动作，由界面逐拍执行。
 * 纯函数 + 确定性（同局面同选择），方便测试和复盘。
 */
import {
  angleBetween,
  centerCount,
  dist,
  edgeKeyOf,
  isCenterCell,
  rayWouldHit,
  same,
} from './board';
import { canPlaceDuckweed, canPlaceWall, canRemoveDuckweed } from './rules';
import type { Action, Cell, GameState, Side } from './types';
import { DUCKWEED_CAP, REACH, WALL_HAND_CAP } from './types';

const CENTER: Cell = { x: 6, y: 6 };

function me(state: GameState) {
  return state.players[1];
}

function foe(state: GameState) {
  return state.players[0];
}

/** 跳到离目标更近的友方浮萍。 */
function bestHopToward(state: GameState, target: Cell): Cell | null {
  const self = me(state).pos;
  let best: Cell | null = null;
  let bestDist = dist(self, target);

  for (const weed of state.duckweeds) {
    if (weed.owner !== 1) continue;
    const cell = { x: weed.x, y: weed.y };
    if (same(cell, self)) continue;
    if (dist(self, cell) > REACH) continue;
    if (same(cell, foe(state).pos)) continue;
    const d = dist(cell, target);
    if (d < bestDist - 0.01) {
      bestDist = d;
      best = cell;
    }
  }
  return best;
}

/** 放一块浮萍，让自己离目标更近。 */
function bestPlaceToward(state: GameState, target: Cell): Cell | null {
  const self = me(state).pos;
  let best: Cell | null = null;
  let bestDist = dist(self, target);

  for (let y = 0; y < state.size; y += 1) {
    for (let x = 0; x < state.size; x += 1) {
      const cell = { x, y };
      if (!canPlaceDuckweed(state, cell)) continue;
      const d = dist(cell, target);
      if (d < bestDist - 0.01) {
        bestDist = d;
        best = cell;
      }
    }
  }
  return best;
}

/** 中央区里能放的空格，取离自己最近的一个。 */
function bestCenterSpot(state: GameState): Cell | null {
  const self = me(state).pos;
  let best: Cell | null = null;
  let bestDist = Infinity;

  for (let y = 5; y <= 7; y += 1) {
    for (let x = 5; x <= 7; x += 1) {
      const cell = { x, y };
      if (!isCenterCell(cell, state.size)) continue;
      if (!canPlaceDuckweed(state, cell)) continue;
      const d = dist(self, cell);
      if (d < bestDist) {
        bestDist = d;
        best = cell;
      }
    }
  }
  return best;
}

/** 随便找个能放的位置（兜底，别浪费行动点）。 */
function anyPlace(state: GameState): Cell | null {
  for (let y = 0; y < state.size; y += 1) {
    for (let x = 0; x < state.size; x += 1) {
      const cell = { x, y };
      if (canPlaceDuckweed(state, cell)) return cell;
    }
  }
  return null;
}

/** 在朝向对手的那条边上立隔板（当掩体用）。 */
function coverWallKey(state: GameState): string | null {
  const self = me(state).pos;
  const enemy = foe(state).pos;
  const dx = enemy.x - self.x;
  const dy = enemy.y - self.y;
  const side: Side = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'e' : 'w') : dy >= 0 ? 's' : 'n';
  const key = edgeKeyOf(self.x, self.y, side, state.size);
  if (!key) return null;
  return canPlaceWall(state, key) ? key : null;
}

export function chooseAiAction(state: GameState): Action | null {
  if (state.phase !== 'play' || state.current !== 1) return null;

  const self = me(state);
  const enemy = foe(state);
  if (state.ap <= 0) return { type: 'endTurn' };

  const d = dist(self.pos, enemy.pos);
  const angle = angleBetween(self.pos, enemy.pos);
  const clear = rayWouldHit(state, self.pos, angle);
  const centerLeft = 9 - centerCount(state, 1);
  const enemyCenter = centerCount(state, 0);

  // 1. 差几步就铺满中央，优先收尾
  if (centerLeft <= 3 && self.duckweed > 0) {
    const spot = bestCenterSpot(state);
    if (spot) return { type: 'placeDuckweed', cell: spot };
  }

  // 2. 对手快铺满中央：先拆他一块
  if (enemyCenter >= 5) {
    const target = state.duckweeds.find(
      (weed) =>
        weed.owner === 0 &&
        isCenterCell(weed, state.size) &&
        canRemoveDuckweed(state, { x: weed.x, y: weed.y }),
    );
    if (target) return { type: 'removeDuckweed', cell: { x: target.x, y: target.y } };
  }

  // 3. 有视线且够近，直接开火（每回合只有一箭）
  if (clear && d <= 7 && !state.shotUsed) return { type: 'shoot', angle };

  // 4. 残血且暴露：先架掩体
  if (self.hp <= 2 && self.walls > 0 && clear) {
    const key = coverWallKey(state);
    if (key) return { type: 'placeWall', key };
  }

  // 5. 往中央挪
  const hop = bestHopToward(state, CENTER);
  if (hop) return { type: 'jump', cell: hop };

  // 6. 铺路
  if (self.duckweed > 0) {
    const toward = bestPlaceToward(state, CENTER);
    if (toward) return { type: 'placeDuckweed', cell: toward };
    const center = bestCenterSpot(state);
    if (center) return { type: 'placeDuckweed', cell: center };
  }

  // 7. 没浮萍就补
  if (self.duckweed === 0 && self.duckweed < DUCKWEED_CAP) return { type: 'buyDuckweed' };

  // 8. 中距离也能射
  if (clear && d <= 12 && !state.shotUsed) return { type: 'shoot', angle };

  // 9. 补隔板
  if (self.walls === 0 && self.walls < WALL_HAND_CAP) return { type: 'buyWall' };

  // 10. 兜底：铺一块、开枪、或者结束
  if (self.duckweed > 0) {
    const spot = anyPlace(state);
    if (spot) return { type: 'placeDuckweed', cell: spot };
  }
  if (clear && !state.shotUsed) return { type: 'shoot', angle };

  return { type: 'endTurn' };
}
