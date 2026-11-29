import { describe, expect, it } from 'vitest';
import { APOTHECARY_ITEMS, ENEMIES, EQUIPMENT, SCRIBE_ITEMS, enemyList } from './data';
import {
  buyEquipment,
  buyItem,
  createRun,
  currentEnemy,
  detectCombos,
  forfeitFight,
  leaveShop,
  mulberry32,
  rerollDice,
  scoreCombo,
  settleFight,
  startShop,
  toggleKeep,
} from './rules';
import type { ComboOption, RunState } from './types';

/** 一个「会玩但不会算」的机器人：够阈值就收，不够就重掷，有钱就买。 */
function bestOption(state: RunState): { option: ComboOption; power: number } | null {
  const enemy = currentEnemy(state, enemyList(state.difficulty));
  let best: { option: ComboOption; power: number } | null = null;
  for (const option of detectCombos(state.dice)) {
    const score = scoreCombo(state, enemy, option, { rerollsLeft: state.rerollsLeft });
    if (!best || score.power > best.power) best = { option, power: score.power };
  }
  return best;
}

/** 只买能提升战力的东西：骰面 / 骰型的力量与精准，以及装备。 */
function spend(state: RunState): RunState {
  let s = state;
  if (!s.shop) return s;
  const items = [...SCRIBE_ITEMS, ...APOTHECARY_ITEMS]
    .filter((it) => it.upgrade?.kind !== 'rerollMax')
    .sort((a, b) => a.cost - b.cost);
  for (const die of s.shop.dice) {
    if (die.usedOn) continue;
    for (const item of items) {
      if (item.die !== die.value) continue;
      const pick = item.upgrade?.kind === 'pickFace' ? 6 : undefined;
      const res = buyItem(s, item.id, [die.id], pick);
      if (res.ok) {
        s = res.state;
        break;
      }
    }
  }
  const free = () => s.shop?.dice.filter((d) => !d.usedOn) ?? [];
  for (const eq of EQUIPMENT) {
    if (s.owned.includes(eq.id)) continue;
    const dice = free();
    for (let i = 0; i < dice.length; i += 1) {
      for (let j = i + 1; j < dice.length; j += 1) {
        if (dice[i].value + dice[j].value !== eq.total) continue;
        const res = buyEquipment(s, eq.id, [dice[i].id, dice[j].id]);
        if (res.ok) s = res.state;
      }
    }
  }
  return s;
}

interface Trace {
  id: string;
  threshold: number;
  power: number;
}

function playOne(seed: number, trace: Trace[], difficulty: RunState['difficulty'] = 'original'): RunState {
  const rng = mulberry32(seed);
  let s = createRun('mercenary', rng, difficulty);
  for (let step = 0; step < 600; step += 1) {
    if (s.phase === 'won' || s.phase === 'lost') return s;
    if (s.phase === 'battle') {
      const enemy = currentEnemy(s, enemyList(s.difficulty));
      let best = bestOption(s);
      let guard = 0;
      while ((!best || best.power < enemy.threshold) && s.rerollsLeft > 0 && guard < 8) {
        guard += 1;
        const keepSet = new Set(best?.option.diceIndex ?? []);
        s.dice.forEach((die, i) => {
          if (die.keep !== keepSet.has(i)) s = toggleKeep(s, die.id);
        });
        s = rerollDice(s, rng);
        best = bestOption(s);
      }
      if (best) trace.push({ id: enemy.id, threshold: enemy.threshold, power: best.power });
      const list = enemyList(s.difficulty);
      s = best ? settleFight(s, list, best.option.combo) : forfeitFight(s, list);
    } else if (s.phase === 'result') {
      s = startShop(s, rng);
    } else if (s.phase === 'shop') {
      s = spend(s);
      s = leaveShop(s, rng);
    } else {
      return s;
    }
  }
  return s;
}

describe('平衡性冒烟测试', () => {
  it('机器人能在 300 局里至少通关若干次，且不会卡死', () => {
    for (const difficulty of ['original', 'relaxed'] as const) {
      const trace: Trace[] = [];
      const results: RunState[] = [];
      for (let seed = 1; seed <= 300; seed += 1) results.push(playOne(seed, trace, difficulty));
      const won = results.filter((r) => r.phase === 'won').length;
      console.log(`${difficulty}: 通关 ${won} / 300`);
    }
    const trace: Trace[] = [];
    const results: RunState[] = [];
    for (let seed = 1; seed <= 300; seed += 1) results.push(playOne(seed, trace));

    const won = results.filter((r) => r.phase === 'won').length;
    const lost = results.filter((r) => r.phase === 'lost').length;
    const stuck = results.length - won - lost;

    const byId = new Map<string, number[]>();
    for (const t of trace) {
      if (!byId.has(t.id)) byId.set(t.id, []);
      byId.get(t.id)!.push(t.power);
    }
    const lines = ENEMIES.map((e) => {
      const arr = byId.get(e.id) ?? [];
      const avg = arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
      return `${e.id} 阈值 ${e.threshold} 平均战力 ${avg} 样本 ${arr.length}`;
    });

    console.log(lines.join('\n'));
    console.log(`通关 ${won} / 失败 ${lost} / 卡住 ${stuck}`);
    expect(stuck).toBe(0);
    expect(won).toBeGreaterThan(0);
  });
});
