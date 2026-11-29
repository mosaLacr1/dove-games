/**
 * 一页任务（One Page Quest）· 斑鸠版 —— 纯数据类型。
 * 这一层不 import React / DOM，规则全部可以单测。
 */

export type StatKey = 'strength' | 'accuracy' | 'gold';

export type FaceValue = 1 | 2 | 3 | 4 | 5 | 6;

export type ComboKind =
  | 'pair'
  | 'twoPair'
  | 'threeOfAKind'
  | 'parity'
  | 'fullHouse'
  | 'fourOfAKind'
  | 'fiveOfAKind';

export interface StatBlock {
  strength: number;
  accuracy: number;
  gold: number;
}

/** 骰面表：6 个点数各自的 力量 / 精准 / 金币。 */
export type FaceSheet = Record<FaceValue, StatBlock>;

/** 骰型表：7 种骰型各自的 力量 / 精准 / 金币。 */
export type ComboSheet = Record<ComboKind, StatBlock>;

export interface SheetState {
  face: FaceSheet;
  combo: ComboSheet;
}

export type Phase = 'battle' | 'result' | 'shop' | 'won' | 'lost';

export interface Die {
  /** 稳定 id，重掷后不变，方便 UI 做动画与保留选择 */
  id: number;
  value: FaceValue;
  /** 玩家点了「保留」，重掷时不参与 */
  keep: boolean;
  /** 本轮是否被重掷过（仅展示用） */
  rerolled: boolean;
}

export type HeroId = 'mercenary' | 'apprentice' | 'scavenger';

export interface Hero {
  id: HeroId;
  name: string;
  /** 一句话能力说明 */
  ability: string;
  /** 开局金币 */
  startGold: number;
  /** 开局重掷上限 */
  startRerolls: number;
  /** 大胜额外金币 */
  critBonus: number;
}

/* ---------------------------------- 商人 ---------------------------------- */

export type MerchantId = 'scribe' | 'apothecary' | 'marie';

/** 永久强化：写进数值表，可累加，受 20 上限约束。 */
export type UpgradeEffect =
  | { kind: 'faceStat'; face: FaceValue; stat: StatKey; amount: number }
  | { kind: 'facesStat'; faces: FaceValue[]; stat: StatKey; amount: number }
  | { kind: 'comboStat'; combo: ComboKind; stat: StatKey; amount: number }
  /** 让玩家自己挑一个骰面（界面里弹选择） */
  | { kind: 'pickFace'; stat: StatKey; amount: number }
  | { kind: 'rerollMax'; amount: number };

/** 装备的被动，只在战斗结算时参与计算。 */
export type Passive =
  | { kind: 'comboStatBonus'; combo: ComboKind; stat: StatKey; amount: number }
  | { kind: 'goldPerDieOutside'; amount: number }
  | { kind: 'goldPerSixOutside'; amount: number }
  | { kind: 'goldIfAllOdd'; amount: number }
  | { kind: 'goldIfAllEven'; amount: number }
  | { kind: 'goldPerUnusedReroll'; amount: number }
  | { kind: 'accuracyFlat'; amount: number }
  | { kind: 'scribeDiscount'; amount: number }
  | { kind: 'rerollMax'; amount: number }
  | { kind: 'goldNow'; amount: number };

export type ItemId = string;

export interface MerchantItem {
  id: ItemId;
  merchant: MerchantId;
  name: string;
  /** 左上角：需要的骰点（书记 / 药剂师） */
  die: FaceValue;
  /** 右上角：金币价格 */
  cost: number;
  /** 横幅上的说明 */
  blurb: string;
  /** 书记与药剂师的永久强化 */
  upgrade?: UpgradeEffect;
}

export interface Equipment {
  id: ItemId;
  merchant: 'marie';
  name: string;
  /** 两骰之和 */
  total: number;
  cost: number;
  blurb: string;
  passive: Passive;
}

export interface BossRule {
  kind: 'evenNoAccuracy' | 'halfGoldUnlessCritical' | 'suppressEquipment';
  text: string;
}

export interface Enemy {
  id: string;
  act: number;
  /** 同幕内第几个（0-3），3 是 Boss */
  slot: number;
  name: string;
  subtitle: string;
  threshold: number;
  boss?: BossRule;
  /** 大胜开箱的金币 */
  chest: number;
}

/* --------------------------------- 战斗 --------------------------------- */

export interface ComboOption {
  combo: ComboKind;
  /** 参与计算的骰子下标 */
  diceIndex: number[];
  /** 参与计算的骰子点数（升序） */
  values: FaceValue[];
}

export interface ScoreBreakdown {
  combo: ComboKind;
  usedDice: FaceValue[];
  /** 骰面提供的力量 / 精准 / 金币 */
  faceStrength: number;
  faceAccuracy: number;
  faceGold: number;
  /** 骰型提供的力量 / 精准 / 金币 */
  comboStrength: number;
  comboAccuracy: number;
  comboGold: number;
  /** 装备与规则修正后的最终值 */
  strength: number;
  accuracy: number;
  power: number;
  /** 本场可获得的金币（不含胜负奖励） */
  gold: number;
}

export type Outcome = 'critical' | 'victory' | 'defeat';

export interface FightResult {
  outcome: Outcome;
  threshold: number;
  score: ScoreBreakdown;
  /** 胜负带来的金币（含未用重掷、大胜额外） */
  rewardGold: number;
  chestGold: number;
  /** 结算后解锁的商店骰子数 */
  shopDice: number;
  notes: string[];
}

/* --------------------------------- 商店 --------------------------------- */

export interface ShopDie {
  id: number;
  value: FaceValue;
  usedOn: ItemId | null;
}

export interface ShopState {
  dice: ShopDie[];
  /** 已经买过的商品 id（同一轮里每颗骰子可用一次） */
  purchases: { itemId: ItemId; cost: number; dieIds: number[] }[];
  /** 已售罄的装备（每局只能拿一次） */
  soldOut: ItemId[];
}

/* --------------------------------- 存档 --------------------------------- */

export interface RunState {
  hero: HeroId;
  /** 第三幕阈值用哪一套：斑鸠版校准 / 原作印刷值 */
  difficulty: 'original' | 'relaxed';
  /** 无尽模式：每进一次无尽，所有阈值再 ×10 */
  scale: number;
  sheet: SheetState;
  gold: number;
  rerollMax: number;
  rerollsLeft: number;
  act: number;
  enemySlot: number;
  phase: Phase;
  dice: Die[];
  /** 本场已支付 40 金币保住装备（第三幕 Boss） */
  paidOff: boolean;
  result: FightResult | null;
  shop: ShopState | null;
  owned: ItemId[];
  /** 本局已购买的书记 / 药剂商品（可重复购买，仅做统计） */
  bought: ItemId[];
  log: string[];
}
