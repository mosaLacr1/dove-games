import { describe, expect, it } from 'vitest';
import {
  COMBO_BASE,
  ENEMIES,
  FACE_BASE,
  FACE_VALUES,
  HEROES,
  STAT_CAP,
  findEquipment,
  findItem,
} from './data';
import {
  advance,
  applyUpgrade,
  buyEquipment,
  buyItem,
  createRun,
  createSheet,
  currentEnemy,
  detectCombos,
  findCombo,
  makeDie,
  mulberry32,
  normalizeStrength,
  outcomeOf,
  payOffEquipment,
  rerollDice,
  rerollShopDice,
  scoreCombo,
  settleFight,
  startEndless,
  startShop,
  toggleKeep,
} from './rules';
import type { Die, FaceValue, RunState } from './types';

function dice(...values: FaceValue[]): Die[] {
  return values.map((v) => makeDie(v));
}

function baseRun(over: Partial<RunState> = {}): RunState {
  const rng = mulberry32(1);
  return { ...createRun('mercenary', rng), ...over };
}

const enemy = (id: string) => ENEMIES.find((e) => e.id === id)!;

describe('数值表', () => {
  it('骰面基础值与原作一致', () => {
    expect(FACE_BASE[1]).toEqual({ strength: 1, accuracy: 1, gold: 2 });
    expect(FACE_BASE[2]).toEqual({ strength: 2, accuracy: 2, gold: 0 });
    expect(FACE_BASE[3]).toEqual({ strength: 3, accuracy: 1, gold: 1 });
    expect(FACE_BASE[4]).toEqual({ strength: 4, accuracy: 0, gold: 2 });
    expect(FACE_BASE[5]).toEqual({ strength: 5, accuracy: 1, gold: 0 });
    expect(FACE_BASE[6]).toEqual({ strength: 6, accuracy: 0, gold: 1 });
  });

  it('七种骰型初始都是 0 / 3 / 0', () => {
    for (const row of Object.values(COMBO_BASE)) {
      expect(row).toEqual({ strength: 0, accuracy: 3, gold: 0 });
    }
  });

  it('createSheet 返回可修改的副本', () => {
    const sheet = createSheet();
    sheet.face[1].strength = 9;
    expect(FACE_BASE[1].strength).toBe(1);
  });
});

describe('骰型判定', () => {
  it('识别对子 / 两对 / 三条 / 葫芦 / 四条 / 五条', () => {
    expect(detectCombos(dice(1, 1, 3, 4, 6)).map((c) => c.combo)).toContain('pair');
    expect(detectCombos(dice(1, 1, 3, 3, 6)).map((c) => c.combo)).toContain('twoPair');
    expect(detectCombos(dice(1, 1, 1, 3, 6)).map((c) => c.combo)).toContain('threeOfAKind');
    expect(detectCombos(dice(1, 1, 1, 3, 3)).map((c) => c.combo)).toContain('fullHouse');
    expect(detectCombos(dice(1, 1, 1, 1, 6)).map((c) => c.combo)).toContain('fourOfAKind');
    expect(detectCombos(dice(4, 4, 4, 4, 4)).map((c) => c.combo)).toContain('fiveOfAKind');
  });

  it('同奇偶要三种点数齐全', () => {
    expect(detectCombos(dice(1, 3, 5, 1, 3)).map((c) => c.combo)).toContain('parity');
    expect(detectCombos(dice(2, 4, 6, 6, 2)).map((c) => c.combo)).toContain('parity');
    // 全偶但缺 6
    expect(detectCombos(dice(2, 4, 2, 4, 2)).map((c) => c.combo)).not.toContain('parity');
    // 奇偶混合
    expect(detectCombos(dice(1, 3, 5, 2, 4)).map((c) => c.combo)).not.toContain('parity');
  });

  it('同一种骰型取点数最高的那组', () => {
    const option = findCombo(dice(1, 1, 5, 5, 6), 'pair');
    expect(option?.values).toEqual([5, 5]);
  });
});

describe('战力计算', () => {
  it('规则书示例：2/2/2/3/6 选三条 → 力量 6、精准 9、战力 54', () => {
    const state = baseRun({ dice: dice(2, 2, 2, 3, 6) });
    const option = findCombo(state.dice, 'threeOfAKind')!;
    const score = scoreCombo(state, enemy('a1m1'), option);
    expect(score.strength).toBe(6);
    expect(score.accuracy).toBe(9);
    expect(score.power).toBe(54);
  });

  it('力量达到 20 时向下取整到 10 的倍数', () => {
    expect(normalizeStrength(19)).toBe(19);
    expect(normalizeStrength(20)).toBe(20);
    expect(normalizeStrength(26)).toBe(20);
    expect(normalizeStrength(39)).toBe(30);
    expect(normalizeStrength(41)).toBe(40);
  });

  it('对子之外未使用的骰子不计入力量', () => {
    const state = baseRun({ dice: dice(6, 6, 1, 1, 1) });
    const option = findCombo(state.dice, 'pair')!;
    const score = scoreCombo(state, enemy('a1m1'), option);
    expect(score.faceStrength).toBe(12);
    expect(score.accuracy).toBe(3 + 0); // 骰面 6 的精准是 0
  });

  it('第一幕 Boss：偶数骰面不提供精准', () => {
    const state = baseRun({ dice: dice(2, 2, 3, 3, 5) });
    const option = findCombo(state.dice, 'twoPair')!;
    const normal = scoreCombo(state, enemy('a1m1'), option);
    const boss = scoreCombo(state, enemy('a1boss'), option);
    expect(boss.accuracy).toBeLessThan(normal.accuracy);
  });
});

describe('胜负判定', () => {
  it('达到阈值即胜利，达到两倍为大胜', () => {
    expect(outcomeOf(24, 25)).toBe('defeat');
    expect(outcomeOf(25, 25)).toBe('victory');
    expect(outcomeOf(49, 25)).toBe('victory');
    expect(outcomeOf(50, 25)).toBe('critical');
  });
});

describe('战斗结算', () => {
  it('胜利：金币含骰面收益与未用重掷 ×3', () => {
    const state = baseRun({ dice: dice(6, 6, 6, 6, 6), rerollsLeft: 2 });
    const next = settleFight(state, ENEMIES, 'fiveOfAKind');
    expect(next.result?.outcome).toBe('critical');
    // 骰面 6 每颗 1 金币 = 5，骰型 0，未用重掷 2 次 = 6
    expect(next.result?.rewardGold).toBe(5 + 0 + 2 * 3);
  });

  it('失败只拿骰面金币，且不触发重掷奖励', () => {
    const state = baseRun({
      dice: dice(1, 1, 2, 4, 6),
      rerollsLeft: 3,
      enemySlot: 0,
    });
    const next = settleFight(state, ENEMIES, 'pair');
    expect(next.result?.outcome).toBe('defeat');
    expect(next.result?.rewardGold).toBe(2 * 2); // 骰面 1 的金币是 2
    expect(next.phase).toBe('result');
  });

  it('大胜额外开箱，商店给 5 颗骰子', () => {
    const state = baseRun({ dice: dice(6, 6, 6, 6, 6) });
    const next = settleFight(state, ENEMIES, 'fiveOfAKind');
    expect(next.result?.chestGold).toBe(enemy('a1m1').chest);
    expect(next.result?.shopDice).toBe(5);
  });

  it('对 Boss 失败直接结束游戏', () => {
    const state = baseRun({ dice: dice(1, 1, 2, 3, 4), act: 0, enemySlot: 3 });
    const next = settleFight(state, ENEMIES, 'pair');
    expect(next.phase).toBe('lost');
  });

  it('击败第三幕 Boss 即通关', () => {
    const state = baseRun({ dice: dice(6, 6, 6, 6, 6), act: 2, enemySlot: 3 });
    const sheet = { ...state.sheet };
    for (const f of FACE_VALUES) {
      sheet.face[f] = { strength: 20, accuracy: 20, gold: 20 };
    }
    const next = settleFight({ ...state, sheet }, ENEMIES, 'fiveOfAKind');
    expect(next.result?.outcome).not.toBe('defeat');
    expect(next.phase).toBe('result');
    const afterShop = advance({ ...next, shop: null }, mulberry32(2));
    expect(afterShop.phase).toBe('won');
  });

  it('塞壬让普通胜利的金币减半', () => {
    const state = baseRun({ dice: dice(2, 2, 2, 3, 6), act: 1, enemySlot: 3 });
    const strong: RunState = { ...state, sheet: createSheet() };
    // 力量 15×3=45→40，精准 5×3+3=18，战力 720：过 600 但不到 1200
    for (const f of FACE_VALUES) strong.sheet.face[f] = { strength: 15, accuracy: 5, gold: 2 };
    const win = settleFight(strong, ENEMIES, 'threeOfAKind');
    expect(win.result?.outcome).toBe('victory');
    expect(win.result?.notes.join()).toContain('减半');
  });
});

describe('重掷', () => {
  it('只重掷未保留的骰子，并消耗一次重掷', () => {
    const state = baseRun({ dice: dice(1, 2, 3, 4, 5) });
    const kept = toggleKeep(state, state.dice[0].id);
    const rng = mulberry32(7);
    const next = rerollDice(kept, rng);
    expect(next.rerollsLeft).toBe(state.rerollsLeft - 1);
    expect(next.dice[0].value).toBe(1);
    expect(next.dice[1].rerolled).toBe(true);
  });

  it('重掷次数用完就不能再掷', () => {
    const state = baseRun({ dice: dice(1, 2, 3, 4, 5), rerollsLeft: 0 });
    expect(rerollDice(state, mulberry32(3))).toBe(state);
  });

  it('全部保留时重掷无效', () => {
    let state = baseRun({ dice: dice(1, 2, 3, 4, 5) });
    for (const d of state.dice) state = toggleKeep(state, d.id);
    expect(rerollDice(state, mulberry32(3))).toBe(state);
  });
});

describe('商店', () => {
  it('书记的商品要放对骰点，并扣金币', () => {
    const run = baseRun({ gold: 20, phase: 'result' });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(11));
    const shop = withShop.shop!;
    shop.dice[0].value = 6;
    const item = findItem('scribe-fragment')!;
    const res = buyItem(withShop, item.id, [shop.dice[0].id], 1);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.gold).toBe(20 - item.cost);
      expect(res.state.sheet.face[1].strength).toBe(FACE_BASE[1].strength + 2);
    }
  });

  it('骰点不对会被拒绝', () => {
    const run = baseRun({ gold: 20, phase: 'result' });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(11));
    withShop.shop!.dice[0].value = 5;
    const res = buyItem(withShop, 'scribe-fragment', [withShop.shop!.dice[0].id], 1);
    expect(res.ok).toBe(false);
  });

  it('商店里可以用剩余重掷换掉骰子', () => {
    const run = baseRun({ gold: 10, phase: 'result', rerollsLeft: 2 });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(3));
    const id = withShop.shop!.dice[0].id;
    const next = rerollShopDice(withShop, mulberry32(9), [id]);
    expect(next.rerollsLeft).toBe(1);
    expect(next.shop!.dice).toHaveLength(3);
  });

  it('没有剩余重掷时商店重掷无效', () => {
    const run = baseRun({ gold: 10, phase: 'result', rerollsLeft: 0 });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(3));
    const id = withShop.shop!.dice[0].id;
    expect(rerollShopDice(withShop, mulberry32(9), [id])).toBe(withShop);
  });

  it('金币不够会被拒绝', () => {
    const run = baseRun({ gold: 1, phase: 'result' });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(11));
    withShop.shop!.dice[0].value = 6;
    const res = buyItem(withShop, 'scribe-fragment', [withShop.shop!.dice[0].id], 1);
    expect(res.ok).toBe(false);
  });

  it('数值不会超过 20 上限', () => {
    const run = baseRun({ gold: 99, phase: 'result' });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(11));
    const capped: RunState = {
      ...withShop,
      sheet: { ...withShop.sheet, face: { ...withShop.sheet.face, 6: { strength: STAT_CAP, accuracy: 0, gold: 0 } } },
    };
    capped.shop!.dice[0].value = 6;
    const res = buyItem(capped, 'scribe-fragment', [capped.shop!.dice[0].id], 6);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state.sheet.face[6].strength).toBe(STAT_CAP);
  });

  it('装备要看两骰之和，且每局只能拿一次', () => {
    const run = baseRun({ gold: 30, phase: 'result' });
    const withShop = startShop({ ...run, result: { ...run.result!, shopDice: 3 } }, mulberry32(11));
    const eq = findEquipment('eq-ring')!; // 合计 6
    withShop.shop!.dice[0].value = 2;
    withShop.shop!.dice[1].value = 4;
    const ids = [withShop.shop!.dice[0].id, withShop.shop!.dice[1].id];
    const res = buyEquipment(withShop, eq.id, ids);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.owned).toContain(eq.id);
    const again = buyEquipment({ ...res.state, shop: { ...res.state.shop!, dice: withShop.shop!.dice.map((d) => ({ ...d, usedOn: null })) } }, eq.id, ids);
    expect(again.ok).toBe(false);
  });
});

describe('升级', () => {
  it('pickFace 不指定时挑该项最低的骰面', () => {
    const sheet = createSheet();
    const res = applyUpgrade(sheet, { kind: 'pickFace', stat: 'accuracy', amount: 1 });
    // 骰面 4 与 6 的精准都是 0，取最靠前的 4
    expect(res.note).toContain('骰面 4');
  });

  it('rerollMax 升级不改数值表', () => {
    const sheet = createSheet();
    const res = applyUpgrade(sheet, { kind: 'rerollMax', amount: 1 });
    expect(res.sheet.face[1]).toEqual(sheet.face[1]);
  });
});

describe('流程', () => {
  it('每幕四个敌人，打完推进到下一幕', () => {
    let state = baseRun({ dice: dice(6, 6, 6, 6, 6), act: 0, enemySlot: 3 });
    const sheet = createSheet();
    for (const f of FACE_VALUES) sheet.face[f] = { strength: 20, accuracy: 20, gold: 20 };
    state = { ...state, sheet };
    const settled = settleFight(state, ENEMIES, 'fiveOfAKind');
    const next = advance({ ...settled, shop: null }, mulberry32(5));
    expect(next.act).toBe(1);
    expect(next.enemySlot).toBe(0);
    expect(next.phase).toBe('battle');
    expect(next.dice).toHaveLength(5);
  });

  it('无尽模式：跳过第一幕，阈值 ×10', () => {
    const state = baseRun({ act: 2, enemySlot: 3, phase: 'won' });
    const next = startEndless(state, mulberry32(4));
    expect(next.scale).toBe(10);
    expect(next.act).toBe(1);
    expect(next.enemySlot).toBe(0);
    expect(next.phase).toBe('battle');
    expect(currentEnemy(next, ENEMIES).threshold).toBe(2000); // 200 × 10
  });

  it('支付 40 金币可以保住装备', () => {
    const state = baseRun({ act: 2, enemySlot: 3, gold: 100 });
    expect(currentEnemy(state, ENEMIES).id).toBe('a3boss');
    const paid = payOffEquipment(state);
    expect(paid.gold).toBe(60);
    expect(paid.paidOff).toBe(true);
  });

  it('三个英雄的开局配置各不相同', () => {
    const ids = HEROES.map((h) => h.id);
    expect(new Set(ids).size).toBe(HEROES.length);
    expect(HEROES.find((h) => h.id === 'mercenary')?.startGold).toBe(25);
    expect(HEROES.find((h) => h.id === 'apprentice')?.startRerolls).toBe(4);
  });
});
