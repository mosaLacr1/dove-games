/**
 * 一页任务 · 规则引擎（纯函数）。
 *
 * 关键规则（来自原作）：
 * - 战力 = 总力量 × 总精准；力量 ≥20 时先向下取整到 10 的倍数再相乘。
 * - 单项数值上限 20。
 * - 每次重掷消耗 1 个重掷格；重掷可以重掷任意颗未保留的骰子。
 * - 结算：失败拿骰面金币；胜利另加「未用重掷 ×3」；大胜再加宝箱。
 * - 战斗后按 失败3 / 胜利4 / 大胜5 颗骰子逛商店。
 */

import {
  APOTHECARY_ITEMS,
  COMBO_BASE,
  COMBO_LABEL,
  EQUIPMENT,
  FACE_BASE,
  FACE_VALUES,
  HEROES,
  SCRIBE_ITEMS,
  STAT_CAP,
  chestOf,
  findEquipment,
  findItem,
} from './data';
import type {
  ComboKind,
  ComboOption,
  Die,
  Enemy,
  Equipment,
  FaceValue,
  FightResult,
  Hero,
  HeroId,
  MerchantItem,
  Outcome,
  Passive,
  RunState,
  ScoreBreakdown,
  ShopState,
  StatKey,
  UpgradeEffect,
} from './types';

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollFace(rng: Rng): FaceValue {
  return (Math.floor(rng() * 6) + 1) as FaceValue;
}

let dieSeq = 0;

export function makeDie(value: FaceValue): Die {
  dieSeq += 1;
  return { id: dieSeq, value, keep: false, rerolled: false };
}

export function rollDice(count: number, rng: Rng): Die[] {
  return Array.from({ length: count }, () => makeDie(rollFace(rng)));
}

export function hero(id: HeroId): Hero {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}

/* -------------------------------- 数值表 -------------------------------- */

export function createSheet(): RunState['sheet'] {
  const face = { ...FACE_BASE } as RunState['sheet']['face'];
  for (const f of FACE_VALUES) face[f] = { ...FACE_BASE[f] };
  const combo = { ...COMBO_BASE } as RunState['sheet']['combo'];
  for (const k of Object.keys(COMBO_BASE) as ComboKind[]) combo[k] = { ...COMBO_BASE[k] };
  return { face, combo };
}

const clamp = (n: number) => Math.max(0, Math.min(STAT_CAP, n));

/** 在数值表上叠加一次永久强化；返回新表与描述（pickFace 会挑当前最低的面）。 */
export function applyUpgrade(
  sheet: RunState['sheet'],
  upgrade: UpgradeEffect,
  face?: FaceValue,
): { sheet: RunState['sheet']; note: string } {
  const next = createSheet();
  for (const f of FACE_VALUES) next.face[f] = { ...sheet.face[f] };
  for (const k of Object.keys(next.combo) as ComboKind[]) next.combo[k] = { ...sheet.combo[k] };

  const bumpFace = (f: FaceValue, stat: StatKey, amount: number) => {
    const before = next.face[f][stat];
    next.face[f][stat] = clamp(before + amount);
    return next.face[f][stat] - before;
  };

  switch (upgrade.kind) {
    case 'faceStat': {
      const gain = bumpFace(upgrade.face, upgrade.stat, upgrade.amount);
      return { sheet: next, note: `骰面 ${upgrade.face} +${gain} ${STAT_NAME[upgrade.stat]}` };
    }
    case 'facesStat': {
      let total = 0;
      for (const f of upgrade.faces) total += bumpFace(f, upgrade.stat, upgrade.amount);
      return {
        sheet: next,
        note: `骰面 ${upgrade.faces.join('/')} 共 +${total} ${STAT_NAME[upgrade.stat]}`,
      };
    }
    case 'comboStat': {
      const key = upgrade.combo;
      const before = next.combo[key][upgrade.stat];
      next.combo[key][upgrade.stat] = clamp(before + upgrade.amount);
      const gain = next.combo[key][upgrade.stat] - before;
      return {
        sheet: next,
        note: `${COMBO_LABEL[key]} +${gain} ${STAT_NAME[upgrade.stat]}`,
      };
    }
    case 'pickFace': {
      const target = face ?? weakestFace(sheet, upgrade.stat);
      const gain = bumpFace(target, upgrade.stat, upgrade.amount);
      return { sheet: next, note: `骰面 ${target} +${gain} ${STAT_NAME[upgrade.stat]}` };
    }
    case 'rerollMax':
      // 重掷上限由调用方处理（不是数值表）
      return { sheet: next, note: `重掷上限 +${upgrade.amount}` };
  }
}

const STAT_NAME: Record<StatKey, string> = { strength: '力量', accuracy: '精准', gold: '金币' };

/** pickFace 默认挑「该项数值最低」的面，避免浪费 */
export function weakestFace(sheet: RunState['sheet'], stat: StatKey): FaceValue {
  let best: FaceValue = 1;
  let bestVal = Number.POSITIVE_INFINITY;
  for (const f of FACE_VALUES) {
    if (sheet.face[f][stat] < bestVal) {
      bestVal = sheet.face[f][stat];
      best = f;
    }
  }
  return best;
}

/* -------------------------------- 骰型 -------------------------------- */

function countValues(dice: Die[]): Map<FaceValue, number> {
  const m = new Map<FaceValue, number>();
  for (const d of dice) m.set(d.value, (m.get(d.value) ?? 0) + 1);
  return m;
}

function indexesOf(dice: Die[], value: FaceValue, count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < dice.length && out.length < count; i += 1) {
    if (dice[i].value === value) out.push(i);
  }
  return out;
}

/** 找出所有合法的骰型（同一种骰型取点数最高的那组骰子）。 */
export function detectCombos(dice: Die[]): ComboOption[] {
  const out: ComboOption[] = [];
  const counts = countValues(dice);
  const entries = [...counts.entries()].sort((a, b) => b[0] - a[0]);

  const push = (combo: ComboKind, idx: number[], values: FaceValue[]) => {
    out.push({ combo, diceIndex: idx, values });
  };

  const five = entries.find(([, c]) => c >= 5);
  if (five) push('fiveOfAKind', indexesOf(dice, five[0], 5), [five[0], five[0], five[0], five[0], five[0]]);

  const four = entries.find(([, c]) => c >= 4);
  if (four) push('fourOfAKind', indexesOf(dice, four[0], 4), [four[0], four[0], four[0], four[0]]);

  const three = entries.find(([, c]) => c >= 3);
  const pairs = entries.filter(([, c]) => c >= 2);
  if (three) {
    const pair = pairs.find(([v]) => v !== three[0]);
    if (pair) {
      const idx = [...indexesOf(dice, three[0], 3), ...indexesOf(dice, pair[0], 2)];
      push('fullHouse', idx, [three[0], three[0], three[0], pair[0], pair[0]]);
    }
    push('threeOfAKind', indexesOf(dice, three[0], 3), [three[0], three[0], three[0]]);
  }

  if (pairs.length >= 2) {
    const [a, b] = pairs;
    const idx = [...indexesOf(dice, a[0], 2), ...indexesOf(dice, b[0], 2)];
    push('twoPair', idx, [a[0], a[0], b[0], b[0]]);
  }
  if (pairs.length >= 1) {
    push('pair', indexesOf(dice, pairs[0][0], 2), [pairs[0][0], pairs[0][0]]);
  }

  // 同奇偶：5 颗骰全奇或全偶，且三种点数都出现
  if (dice.length === 5) {
    const allOdd = dice.every((d) => d.value % 2 === 1);
    const allEven = dice.every((d) => d.value % 2 === 0);
    const needed: FaceValue[] = allOdd ? [1, 3, 5] : [2, 4, 6];
    if ((allOdd || allEven) && needed.every((v) => counts.has(v))) {
      push('parity', dice.map((_, i) => i), dice.map((d) => d.value));
    }
  }

  return out;
}

export function findCombo(dice: Die[], combo: ComboKind): ComboOption | null {
  return detectCombos(dice).find((c) => c.combo === combo) ?? null;
}

/* -------------------------------- 计分 -------------------------------- */

/** 力量 ≥20 时向下取整到 10 的倍数（26 → 20，39 → 30）。 */
export function normalizeStrength(strength: number): number {
  if (strength < 20) return strength;
  return Math.floor(strength / 10) * 10;
}

export function passivesOf(state: RunState): Passive[] {
  return state.owned.map((id) => findEquipment(id)?.passive).filter((p): p is Passive => Boolean(p));
}

export function scoreCombo(
  state: RunState,
  enemy: Enemy,
  option: ComboOption,
  opts: { rerollsLeft: number } = { rerollsLeft: 0 },
): ScoreBreakdown {
  const bossActive = Boolean(enemy.boss);
  const suppress = bossActive && enemy.boss?.kind === 'suppressEquipment' && !state.paidOff;
  const passives = suppress ? [] : passivesOf(state);

  let faceStrength = 0;
  let faceAccuracy = 0;
  let faceGold = 0;
  for (const v of option.values) {
    faceStrength += state.sheet.face[v].strength;
    const evenNoAcc = bossActive && enemy.boss?.kind === 'evenNoAccuracy' && v % 2 === 0;
    faceAccuracy += evenNoAcc ? 0 : state.sheet.face[v].accuracy;
    faceGold += state.sheet.face[v].gold;
  }

  const comboRow = state.sheet.combo[option.combo];
  let comboStrength = comboRow.strength;
  let comboAccuracy = comboRow.accuracy;
  let comboGold = comboRow.gold;

  let accuracyFlat = 0;
  let bonusGold = 0;
  let unusedRerollGold = 0;
  const outside = state.dice.filter((_, i) => !option.diceIndex.includes(i));

  for (const p of passives) {
    switch (p.kind) {
      case 'comboStatBonus':
        if (p.combo === option.combo) {
          if (p.stat === 'strength') comboStrength += p.amount;
          if (p.stat === 'accuracy') comboAccuracy += p.amount;
          if (p.stat === 'gold') comboGold += p.amount;
        }
        break;
      case 'goldPerDieOutside':
        bonusGold += outside.length * p.amount;
        break;
      case 'goldPerSixOutside':
        bonusGold += outside.filter((d) => d.value === 6).length * p.amount;
        break;
      case 'goldIfAllOdd':
        if (option.values.every((v) => v % 2 === 1)) bonusGold += p.amount;
        break;
      case 'goldIfAllEven':
        if (option.values.every((v) => v % 2 === 0)) bonusGold += p.amount;
        break;
      case 'accuracyFlat':
        accuracyFlat += p.amount;
        break;
      case 'goldPerUnusedReroll':
        unusedRerollGold += opts.rerollsLeft * p.amount;
        break;
      case 'scribeDiscount':
      case 'rerollMax':
      case 'goldNow':
        break;
    }
  }

  const rawStrength = faceStrength + comboStrength;
  const strength = normalizeStrength(rawStrength);
  const accuracy = faceAccuracy + comboAccuracy + accuracyFlat;
  const power = strength * accuracy;
  const gold = faceGold + comboGold + bonusGold + unusedRerollGold;

  return {
    combo: option.combo,
    usedDice: option.values,
    faceStrength,
    faceAccuracy,
    faceGold,
    comboStrength,
    comboAccuracy,
    comboGold,
    strength,
    accuracy,
    power,
    gold,
  };
}

export function outcomeOf(power: number, threshold: number): Outcome {
  if (power >= threshold * 2) return 'critical';
  if (power >= threshold) return 'victory';
  return 'defeat';
}

/* -------------------------------- 状态机 -------------------------------- */

export function createRun(heroId: HeroId, rng: Rng, difficulty: RunState['difficulty'] = 'original'): RunState {
  const h = hero(heroId);
  return {
    hero: heroId,
    difficulty,
    scale: 1,
    sheet: createSheet(),
    gold: h.startGold,
    rerollMax: h.startRerolls,
    rerollsLeft: h.startRerolls,
    act: 0,
    enemySlot: 0,
    phase: 'battle',
    dice: rollDice(5, rng),
    paidOff: false,
    result: null,
    shop: null,
    owned: [],
    bought: [],
    log: [`${h.name} 出发了：${h.ability}`],
  };
}

export function rerollMaxOf(state: RunState): number {
  const fromPassives = passivesOf(state)
    .filter((p) => p.kind === 'rerollMax')
    .reduce((sum, p) => sum + (p.kind === 'rerollMax' ? p.amount : 0), 0);
  return state.rerollMax + fromPassives;
}

/** 重掷所有「未保留」的骰子，消耗 1 次重掷。 */
export function rerollDice(state: RunState, rng: Rng): RunState {
  if (state.rerollsLeft <= 0) return state;
  const keepAll = state.dice.every((d) => d.keep);
  if (keepAll) return state;
  const dice = state.dice.map((d) =>
    d.keep ? { ...d, rerolled: false } : { ...d, value: rollFace(rng), rerolled: true },
  );
  return { ...state, dice, rerollsLeft: state.rerollsLeft - 1 };
}

export function toggleKeep(state: RunState, dieId: number): RunState {
  return {
    ...state,
    dice: state.dice.map((d) => (d.id === dieId ? { ...d, keep: !d.keep } : d)),
  };
}

/** 第三幕 Boss：支付 40 金币保住装备。 */
export function payOffEquipment(state: RunState): RunState {
  if (state.paidOff || state.gold < 40) return state;
  return { ...state, gold: state.gold - 40, paidOff: true };
}

export function currentEnemy(state: RunState, enemies: Enemy[]): Enemy {
  const act = Math.min(2, state.act);
  const slot = Math.min(3, state.enemySlot);
  const base = enemies.find((e) => e.act === act && e.slot === slot) ?? enemies[0];
  const scale = state.scale ?? 1;
  return scale === 1 ? base : { ...base, threshold: base.threshold * scale };
}

/** 通关后进无尽：跳过第一幕，从第二幕开始，所有阈值 ×10。 */
export function startEndless(state: RunState, rng: Rng): RunState {
  if (state.phase !== 'won') return state;
  return {
    ...state,
    scale: (state.scale ?? 1) * 10,
    act: 1,
    enemySlot: 0,
    phase: 'battle',
    dice: rollDice(5, rng),
    rerollsLeft: rerollMaxOf(state),
    result: null,
    shop: null,
    paidOff: false,
    log: [...state.log, '进入无尽模式：从第二幕重新开始，所有阈值 ×10'],
  };
}

/** 结算当前战斗。 */
export function settleFight(state: RunState, enemies: Enemy[], combo: ComboKind): RunState {
  const enemy = currentEnemy(state, enemies);
  const option = findCombo(state.dice, combo);
  if (!option) return state;

  const h = hero(state.hero);
  const score = scoreCombo(state, enemy, option, { rerollsLeft: state.rerollsLeft });
  const outcome = outcomeOf(score.power, enemy.threshold);
  const notes: string[] = [];

  let rewardGold = score.gold;
  if (outcome !== 'defeat') {
    rewardGold += state.rerollsLeft * 3;
    notes.push(`未使用重掷 ${state.rerollsLeft} 次 → +${state.rerollsLeft * 3} 金币`);
  }
  let chestGold = 0;
  if (outcome === 'critical') {
    chestGold = chestOf(enemy) + h.critBonus;
    notes.push(`大胜开箱 → +${chestGold} 金币`);
  }
  if (enemy.boss?.kind === 'halfGoldUnlessCritical' && outcome === 'victory') {
    rewardGold = Math.floor(rewardGold / 2);
    notes.push('塞壬的歌声让普通胜利的金币减半');
  }

  const shopDice = outcome === 'defeat' ? 3 : outcome === 'victory' ? 4 : 5;
  const result: FightResult = {
    outcome,
    threshold: enemy.threshold,
    score,
    rewardGold,
    chestGold,
    shopDice,
    notes,
  };

  const gold = state.gold + rewardGold + chestGold;
  const logLine =
    outcome === 'defeat'
      ? `不敌 ${enemy.name}（战力 ${score.power} ＜ ${enemy.threshold}）`
      : `${outcome === 'critical' ? '大胜' : '战胜'} ${enemy.name}（战力 ${score.power}，阈值 ${enemy.threshold}）`;

  const base: RunState = {
    ...state,
    gold,
    result,
    phase: 'result',
    log: [...state.log, logLine],
  };

  // 打 Boss 失败：游戏立即结束
  if (outcome === 'defeat' && enemy.boss) {
    return { ...base, phase: 'lost', log: [...base.log, `${enemy.name} 让你倒下了，冒险到此为止`] };
  }
  return base;
}

/** 凑不出骰型又没重掷了：只能认输，本场算失败。 */
export function forfeitFight(state: RunState, enemies: Enemy[]): RunState {
  const enemy = currentEnemy(state, enemies);
  const result: FightResult = {
    outcome: 'defeat',
    threshold: enemy.threshold,
    score: {
      combo: 'pair',
      usedDice: [],
      faceStrength: 0,
      faceAccuracy: 0,
      faceGold: 0,
      comboStrength: 0,
      comboAccuracy: 0,
      comboGold: 0,
      strength: 0,
      accuracy: 0,
      power: 0,
      gold: 0,
    },
    rewardGold: 0,
    chestGold: 0,
    shopDice: 3,
    notes: ['五颗骰子凑不出任何骰型，只能认输'],
  };
  const base: RunState = {
    ...state,
    result,
    phase: 'result',
    log: [...state.log, `凑不出骰型，败给 ${enemy.name}`],
  };
  if (enemy.boss) {
    return { ...base, phase: 'lost', log: [...base.log, `${enemy.name} 让你倒下了，冒险到此为止`] };
  }
  return base;
}

/** 进入商店：按结算结果掷 3/4/5 颗骰子。 */
export function startShop(state: RunState, rng: Rng): RunState {
  const count = state.result?.shopDice ?? 3;
  const dieValues = rollDice(count, rng);
  const shop: ShopState = {
    dice: dieValues.map((d) => ({ id: d.id, value: d.value, usedOn: null })),
    purchases: [],
    soldOut: state.owned.filter((id) => Boolean(findEquipment(id))),
  };
  return { ...state, phase: 'shop', shop };
}

export function shopCost(state: RunState, item: MerchantItem | Equipment): number {
  const discount = passivesOf(state)
    .filter((p) => p.kind === 'scribeDiscount')
    .reduce((s, p) => s + (p.kind === 'scribeDiscount' ? p.amount : 0), 0);
  const already = state.shop?.purchases.some((p) => p.itemId === item.id) ? 1 : 0;
  if (item.merchant === 'scribe' && discount > 0 && already === 0) {
    return Math.max(0, item.cost - discount);
  }
  return item.cost;
}

export type BuyResult =
  | { ok: true; state: RunState; note: string }
  | { ok: false; reason: string };

/** 用骰子买书记 / 药剂师的商品。 */
export function buyItem(
  state: RunState,
  itemId: string,
  dieIds: number[],
  face?: FaceValue,
): BuyResult {
  const item = findItem(itemId);
  if (!item) return { ok: false, reason: '没有这件商品' };
  if (!state.shop) return { ok: false, reason: '现在不在商店' };
  if (dieIds.length !== 1) return { ok: false, reason: '需要恰好 1 颗骰子' };
  const die = state.shop.dice.find((d) => d.id === dieIds[0]);
  if (!die) return { ok: false, reason: '没有这颗骰子' };
  if (die.usedOn) return { ok: false, reason: '这颗骰子已经用掉了' };
  if (die.value !== item.die) return { ok: false, reason: `需要点数 ${item.die}，这颗是 ${die.value}` };

  const cost = shopCost(state, item);
  if (state.gold < cost) return { ok: false, reason: `金币不够（需要 ${cost}）` };

  if (item.upgrade?.kind === 'pickFace' && face === undefined) {
    return { ok: false, reason: 'pickFace' };
  }

  const applied = item.upgrade ? applyUpgrade(state.sheet, item.upgrade, face) : null;
  const extraReroll =
    item.upgrade?.kind === 'rerollMax' ? item.upgrade.amount : 0;

  const shop: ShopState = {
    ...state.shop,
    dice: state.shop.dice.map((d) => (d.id === die.id ? { ...d, usedOn: item.id } : d)),
    purchases: [...state.shop.purchases, { itemId: item.id, cost, dieIds }],
  };

  return {
    ok: true,
    note: applied?.note ?? item.blurb,
    state: {
      ...state,
      gold: state.gold - cost,
      sheet: applied?.sheet ?? state.sheet,
      rerollMax: state.rerollMax + extraReroll,
      rerollsLeft: state.rerollsLeft + extraReroll,
      bought: [...state.bought, item.id],
      shop,
      log: [...state.log, `买下 ${item.name}：${applied?.note ?? item.blurb}（-${cost} 金币）`],
    },
  };
}

/** 用两颗骰子之和买玛丽-阿涅斯的装备。 */
export function buyEquipment(state: RunState, itemId: string, dieIds: number[]): BuyResult {
  const eq = findEquipment(itemId);
  if (!eq) return { ok: false, reason: '没有这件装备' };
  if (!state.shop) return { ok: false, reason: '现在不在商店' };
  if (state.owned.includes(eq.id)) return { ok: false, reason: '每件装备每局只能拿一次' };
  if (dieIds.length !== 2) return { ok: false, reason: '需要恰好 2 颗骰子' };
  const dice = dieIds.map((id) => state.shop?.dice.find((d) => d.id === id));
  if (dice.some((d) => !d || d.usedOn)) return { ok: false, reason: '有骰子已经用掉了' };
  const total = dice.reduce((s, d) => s + (d?.value ?? 0), 0);
  if (total !== eq.total) return { ok: false, reason: `需要两骰之和 ${eq.total}，现在是 ${total}` };
  if (state.gold < eq.cost) return { ok: false, reason: `金币不够（需要 ${eq.cost}）` };

  const immediate = eq.passive.kind === 'goldNow' ? eq.passive.amount : 0;
  const rerollUp = eq.passive.kind === 'rerollMax' ? eq.passive.amount : 0;
  const shop: ShopState = {
    ...state.shop,
    dice: state.shop.dice.map((d) =>
      dieIds.includes(d.id) ? { ...d, usedOn: eq.id } : d,
    ),
    purchases: [...state.shop.purchases, { itemId: eq.id, cost: eq.cost, dieIds }],
    soldOut: [...state.shop.soldOut, eq.id],
  };

  return {
    ok: true,
    note: eq.blurb,
    state: {
      ...state,
      gold: state.gold - eq.cost + immediate,
      owned: [...state.owned, eq.id],
      rerollMax: state.rerollMax + rerollUp,
      shop,
      log: [...state.log, `买下 ${eq.name}：${eq.blurb}（-${eq.cost} 金币）`],
    },
  };
}

/**
 * 商店里用「本场没用完的重掷」换掉选中的骰子。
 * 规则：战斗中剩下的重掷，可以在商人阶段重掷一颗或多颗商店骰子。
 */
export function rerollShopDice(state: RunState, rng: Rng, dieIds: number[]): RunState {
  if (!state.shop || state.rerollsLeft <= 0) return state;
  const targets = state.shop.dice.filter((d) => dieIds.includes(d.id) && !d.usedOn);
  if (targets.length === 0) return state;
  const targetIds = new Set(targets.map((t) => t.id));
  return {
    ...state,
    rerollsLeft: state.rerollsLeft - 1,
    shop: {
      ...state.shop,
      dice: state.shop.dice.map((d) =>
        targetIds.has(d.id) ? { ...d, value: rollFace(rng) } : d,
      ),
    },
    log: [...state.log, `在商店重掷 ${targets.length} 颗骰子`],
  };
}

/** 离开商店，进入下一场战斗（或通关 / 失败）。 */
export function leaveShop(state: RunState, rng: Rng): RunState {
  return advance(state, rng);
}

export function advance(state: RunState, rng: Rng): RunState {
  const slot = state.enemySlot;
  const act = state.act;
  // 必须是刚打完的敌人
  if (slot === 3) {
    if (act === 2) {
      return { ...state, phase: 'won', log: [...state.log, '三幕通关！'] };
    }
    return {
      ...state,
      act: act + 1,
      enemySlot: 0,
      phase: 'battle',
      dice: rollDice(5, rng),
      rerollsLeft: rerollMaxOf({ ...state, act: act + 1, enemySlot: 0 }),
      result: null,
      shop: null,
      paidOff: false,
    };
  }
  return {
    ...state,
    enemySlot: slot + 1,
    phase: 'battle',
    dice: rollDice(5, rng),
    rerollsLeft: rerollMaxOf({ ...state, enemySlot: slot + 1 }),
    result: null,
    shop: null,
    paidOff: false,
  };
}

/** 通关后继续无尽模式：回到第二幕，所有阈值 ×10。 */
export function endlessMultiplier(state: RunState): number {
  return state.phase === 'won' ? 10 : 1;
}

export const MERCHANTS = {
  scribe: SCRIBE_ITEMS,
  apothecary: APOTHECARY_ITEMS,
  marie: EQUIPMENT,
} as const;
