/**
 * 一页任务 · 数据表。
 *
 * 数值来自原作游戏表（Face Values / Combination Values），斑鸠版只换皮：
 *   骰面：1→力量1精准1金币2 / 2→2·2·0 / 3→3·1·1 / 4→4·0·2 / 5→5·1·0 / 6→6·0·1
 *   骰型：七种骰型的初始值统一为 力量0 精准3 金币0
 * 上限：单项 20；力量 ≥20 时先向下取整到 10 的倍数再乘精准。
 */

import type {
  ComboKind,
  ComboSheet,
  Enemy,
  Equipment,
  FaceSheet,
  FaceValue,
  Hero,
  MerchantItem,
  StatKey,
} from './types';

export const STAT_CAP = 20;

export const STAT_LABEL: Record<StatKey, string> = {
  strength: '力量',
  accuracy: '精准',
  gold: '金币',
};

export const COMBO_LABEL: Record<ComboKind, string> = {
  pair: '对子',
  twoPair: '两对',
  threeOfAKind: '三条',
  parity: '同奇偶',
  fullHouse: '葫芦',
  fourOfAKind: '四条',
  fiveOfAKind: '五条',
};

/** 每种骰型需要几颗骰子（用于提示） */
export const COMBO_DICE: Record<ComboKind, number> = {
  pair: 2,
  twoPair: 4,
  threeOfAKind: 3,
  parity: 5,
  fullHouse: 5,
  fourOfAKind: 4,
  fiveOfAKind: 5,
};

export const FACE_BASE: FaceSheet = {
  1: { strength: 1, accuracy: 1, gold: 2 },
  2: { strength: 2, accuracy: 2, gold: 0 },
  3: { strength: 3, accuracy: 1, gold: 1 },
  4: { strength: 4, accuracy: 0, gold: 2 },
  5: { strength: 5, accuracy: 1, gold: 0 },
  6: { strength: 6, accuracy: 0, gold: 1 },
};

export const COMBO_BASE: ComboSheet = {
  pair: { strength: 0, accuracy: 3, gold: 0 },
  twoPair: { strength: 0, accuracy: 3, gold: 0 },
  threeOfAKind: { strength: 0, accuracy: 3, gold: 0 },
  parity: { strength: 0, accuracy: 3, gold: 0 },
  fullHouse: { strength: 0, accuracy: 3, gold: 0 },
  fourOfAKind: { strength: 0, accuracy: 3, gold: 0 },
  fiveOfAKind: { strength: 0, accuracy: 3, gold: 0 },
};

export const HEROES: Hero[] = [
  {
    id: 'mercenary',
    name: '佣兵斑鸠',
    ability: '开局钱袋里多 25 金币。',
    startGold: 25,
    startRerolls: 3,
    critBonus: 0,
  },
  {
    id: 'apprentice',
    name: '学徒斑鸠',
    ability: '每场战斗多 1 次重掷（上限 4）。',
    startGold: 0,
    startRerolls: 4,
    critBonus: 0,
  },
  {
    id: 'scavenger',
    name: '拾荒斑鸠',
    ability: '每次大胜额外获得 10 金币。',
    startGold: 0,
    startRerolls: 3,
    critBonus: 10,
  },
];

export const MINION_NAMES: Record<number, string[]> = {
  0: ['偷菇斑鸠', '啄壳斑鸠', '看院斑鸠'],
  1: ['哼歌斑鸠', '迷雾斑鸠', '回音斑鸠'],
  2: ['拾金斑鸠', '盘踞斑鸠', '守宝斑鸠'],
};

export const ACT_TITLES = ['第一幕 · 蘑菇农场大逃亡', '第二幕 · 塞壬的魅惑之歌', '第三幕 · 贪心巨龙的觊觎'];

export const ACT_SUBTITLES = ['农场里的小麻烦', '歌声会让人忘记逃跑', '龙的宝库里全是斑鸠'];

export const ENEMIES: Enemy[] = [
  // 第一幕 25 / 50 / 75 / 150
  { id: 'a1m1', act: 0, slot: 0, name: MINION_NAMES[0][0], subtitle: '它只是想偷一颗蘑菇', threshold: 25, chest: 5 },
  { id: 'a1m2', act: 0, slot: 1, name: MINION_NAMES[0][1], subtitle: '壳硬，嘴更硬', threshold: 50, chest: 5 },
  { id: 'a1m3', act: 0, slot: 2, name: MINION_NAMES[0][2], subtitle: '守着院子不让过', threshold: 75, chest: 5 },
  {
    id: 'a1boss',
    act: 0,
    slot: 3,
    name: '农场主 · 大斑鸠',
    subtitle: '农场的真正主人',
    threshold: 150,
    chest: 10,
    boss: { kind: 'evenNoAccuracy', text: '本场战斗中，偶数骰面不提供精准。' },
  },
  // 第二幕 200 / 300 / 400 / 600
  { id: 'a2m1', act: 1, slot: 0, name: MINION_NAMES[1][0], subtitle: '哼着让人走神的调子', threshold: 200, chest: 10 },
  { id: 'a2m2', act: 1, slot: 1, name: MINION_NAMES[1][1], subtitle: '藏在雾里数拍子', threshold: 300, chest: 10 },
  { id: 'a2m3', act: 1, slot: 2, name: MINION_NAMES[1][2], subtitle: '把歌声传得很远', threshold: 400, chest: 10 },
  {
    id: 'a2boss',
    act: 1,
    slot: 3,
    name: '塞壬 · 歌鸟',
    subtitle: '听过她唱歌的斑鸠都没回来',
    threshold: 600,
    chest: 20,
    boss: { kind: 'halfGoldUnlessCritical', text: '本场若只是普通胜利（未达成大胜），金币收益减半。' },
  },
  // 第三幕 800 / 1100 / 1400 / 2000
  { id: 'a3m1', act: 2, slot: 0, name: MINION_NAMES[2][0], subtitle: '见到金币就走不动', threshold: 800, chest: 20 },
  { id: 'a3m2', act: 2, slot: 1, name: MINION_NAMES[2][1], subtitle: '盘在宝库门口', threshold: 1100, chest: 20 },
  { id: 'a3m3', act: 2, slot: 2, name: MINION_NAMES[2][2], subtitle: '寸步不离那堆金子', threshold: 1400, chest: 20 },
  {
    id: 'a3boss',
    act: 2,
    slot: 3,
    name: '贪婪巨龙 · 冠斑鸠',
    subtitle: '宝库的主人，也是最后一战',
    threshold: 2000,
    chest: 40,
    boss: { kind: 'suppressEquipment', text: '本场战斗中忽略你的所有装备；战斗开始时支付 40 金币可以保住装备。' },
  },
];

export const SCRIBE_ITEMS: MerchantItem[] = [
  {
    id: 'scribe-fragment',
    merchant: 'scribe',
    name: '远古残页',
    die: 6,
    cost: 5,
    blurb: '任一骰面 +2 力量',
    upgrade: { kind: 'pickFace', stat: 'strength', amount: 2 },
  },
  {
    id: 'scribe-enchant',
    merchant: 'scribe',
    name: '禁忌附魔',
    die: 3,
    cost: 3,
    blurb: '骰面 2 / 4 / 6 各 +2 精准',
    upgrade: { kind: 'facesStat', faces: [2, 4, 6], stat: 'accuracy', amount: 2 },
  },
  {
    id: 'scribe-scroll',
    merchant: 'scribe',
    name: '终焉卷轴',
    die: 5,
    cost: 4,
    blurb: '任一骰面 +2 金币',
    upgrade: { kind: 'pickFace', stat: 'gold', amount: 2 },
  },
  {
    id: 'scribe-vellum',
    merchant: 'scribe',
    name: '遗忘羊皮',
    die: 1,
    cost: 3,
    blurb: '骰面 1 / 3 / 5 各 +2 力量',
    upgrade: { kind: 'facesStat', faces: [1, 3, 5], stat: 'strength', amount: 2 },
  },
  {
    id: 'scribe-roll',
    merchant: 'scribe',
    name: '原初卷录',
    die: 4,
    cost: 4,
    blurb: '任一骰面 +3 力量',
    upgrade: { kind: 'pickFace', stat: 'strength', amount: 3 },
  },
  {
    id: 'scribe-seal',
    merchant: 'scribe',
    name: '秘仪封缄',
    die: 2,
    cost: 6,
    blurb: '重掷上限 +1',
    upgrade: { kind: 'rerollMax', amount: 1 },
  },
];

export const APOTHECARY_ITEMS: MerchantItem[] = [
  {
    id: 'apo-vial',
    merchant: 'apothecary',
    name: '增幅瓶',
    die: 3,
    cost: 5,
    blurb: '对子 +2 精准',
    upgrade: { kind: 'comboStat', combo: 'pair', stat: 'accuracy', amount: 2 },
  },
  {
    id: 'apo-brew',
    merchant: 'apothecary',
    name: '辉光酿',
    die: 6,
    cost: 3,
    blurb: '三条 +2 精准',
    upgrade: { kind: 'comboStat', combo: 'threeOfAKind', stat: 'accuracy', amount: 2 },
  },
  {
    id: 'apo-mixture',
    merchant: 'apothecary',
    name: '浑浊合剂',
    die: 5,
    cost: 2,
    blurb: '两对 +2 精准',
    upgrade: { kind: 'comboStat', combo: 'twoPair', stat: 'accuracy', amount: 2 },
  },
  {
    id: 'apo-philter',
    merchant: 'apothecary',
    name: '上品药剂',
    die: 1,
    cost: 4,
    blurb: '同奇偶 +2 精准',
    upgrade: { kind: 'comboStat', combo: 'parity', stat: 'accuracy', amount: 2 },
  },
  {
    id: 'apo-potion',
    merchant: 'apothecary',
    name: '强效药水',
    die: 2,
    cost: 4,
    blurb: '葫芦 +2 精准',
    upgrade: { kind: 'comboStat', combo: 'fullHouse', stat: 'accuracy', amount: 2 },
  },
  {
    id: 'apo-elixir',
    merchant: 'apothecary',
    name: '瞬逝灵药',
    die: 4,
    cost: 1,
    blurb: '五条 +2 精准',
    upgrade: { kind: 'comboStat', combo: 'fiveOfAKind', stat: 'accuracy', amount: 2 },
  },
];

export const EQUIPMENT: Equipment[] = [
  {
    id: 'eq-ring',
    merchant: 'marie',
    name: '远古指环',
    total: 6,
    cost: 3,
    blurb: '对子作为最终骰型时，精准 +2',
    passive: { kind: 'comboStatBonus', combo: 'pair', stat: 'accuracy', amount: 2 },
  },
  {
    id: 'eq-cloak',
    merchant: 'marie',
    name: '野猪斗篷',
    total: 6,
    cost: 3,
    blurb: '最终骰型之外每颗骰子 +1 金币',
    passive: { kind: 'goldPerDieOutside', amount: 1 },
  },
  {
    id: 'eq-headdress',
    merchant: 'marie',
    name: '秃鹫头饰',
    total: 8,
    cost: 4,
    blurb: '最终骰型之外每个 6 点 +4 金币',
    passive: { kind: 'goldPerSixOutside', amount: 4 },
  },
  {
    id: 'eq-gloves',
    merchant: 'marie',
    name: '渡鸦手套',
    total: 10,
    cost: 5,
    blurb: '每次拜访书记，第一件商品便宜 1 金币',
    passive: { kind: 'scribeDiscount', amount: 1 },
  },
  {
    id: 'eq-breastplate',
    merchant: 'marie',
    name: '猛虎胸甲',
    total: 12,
    cost: 6,
    blurb: '最终骰型全为奇数时 +15 金币',
    passive: { kind: 'goldIfAllOdd', amount: 15 },
  },
  {
    id: 'eq-greaves',
    merchant: 'marie',
    name: '蛇形胫甲',
    total: 6,
    cost: 3,
    blurb: '重掷上限 +1',
    passive: { kind: 'rerollMax', amount: 1 },
  },
  {
    id: 'eq-boots',
    merchant: 'marie',
    name: '野猪长靴',
    total: 6,
    cost: 3,
    blurb: '获得时立刻 +10 金币',
    passive: { kind: 'goldNow', amount: 10 },
  },
  {
    id: 'eq-bracers',
    merchant: 'marie',
    name: '秃鹫护腕',
    total: 8,
    cost: 4,
    blurb: '最终骰型全为偶数时 +4 金币',
    passive: { kind: 'goldIfAllEven', amount: 4 },
  },
  {
    id: 'eq-belt',
    merchant: 'marie',
    name: '熊皮腰带',
    total: 10,
    cost: 5,
    blurb: '结算时精准 +3',
    passive: { kind: 'accuracyFlat', amount: 3 },
  },
  {
    id: 'eq-pauldrons',
    merchant: 'marie',
    name: '野猪肩甲',
    total: 12,
    cost: 6,
    blurb: '每个未使用的重掷额外 +5 金币',
    passive: { kind: 'goldPerUnusedReroll', amount: 5 },
  },
  {
    id: 'eq-pendant',
    merchant: 'marie',
    name: '林间吊坠',
    total: 15,
    cost: 8,
    blurb: '葫芦作为最终骰型时，精准 +2',
    passive: { kind: 'comboStatBonus', combo: 'fullHouse', stat: 'accuracy', amount: 2 },
  },
];

export const ALL_ITEMS: MerchantItem[] = [...SCRIBE_ITEMS, ...APOTHECARY_ITEMS];

export function findItem(id: string): MerchantItem | undefined {
  return ALL_ITEMS.find((it) => it.id === id);
}

export function findEquipment(id: string): Equipment | undefined {
  return EQUIPMENT.find((it) => it.id === id);
}

/** 大胜时额外奖励的「宝箱」金币（等于该敌人的 chest） */
export function chestOf(enemy: Enemy): number {
  return enemy.chest;
}

export type Difficulty = 'original' | 'relaxed';

/**
 * 难度：
 * - original：完全照游戏表印的阈值（第三幕 800 / 1100 / 1400 / 2000）。
 * - relaxed：第三幕整体 ×0.75（600 / 825 / 1050 / 1500），给想轻松一点的人。
 */
export function enemyList(difficulty: Difficulty): Enemy[] {
  if (difficulty === 'relaxed') {
    return ENEMIES.map((e) =>
      e.act === 2 ? { ...e, threshold: Math.round((e.threshold * 0.75) / 5) * 5 } : e,
    );
  }
  return ENEMIES;
}

/** 骰面点数（遍历用） */
export const FACE_VALUES: FaceValue[] = [1, 2, 3, 4, 5, 6];
