import type { ComponentType } from 'react';

export type ThemeName = 'light' | 'dark';

export type ToastKind = 'info' | 'success' | 'warn' | 'error';

/** 每个游戏独立的存档命名空间（localStorage，前缀自动隔离）。 */
export interface GameStorage {
  load<T>(key: string, fallback: T): T;
  save<T>(key: string, value: T): void;
  remove(key: string): void;
  clear(): void;
}

/** 外壳交给游戏的能力。游戏不直接碰路由 / localStorage / 全局状态。 */
export interface GameApi {
  /** 游戏 id（等于目录名） */
  id: string;
  /** 返回大厅 */
  exit(): void;
  /** 打开本游戏的规则说明 */
  openRules(): void;
  /** 底部提示条 */
  toast(message: string, kind?: ToastKind): void;
  /** 只属于本游戏的存档 */
  storage: GameStorage;
  /** 当前主题，Canvas / 需要按主题换调色板时用 */
  theme: ThemeName;
}

export interface GameProps {
  api: GameApi;
}

export type GlyphComponent = ComponentType<{ className?: string }>;

/** 卡片色调，对应 tokens.css 里的语义色。 */
export type GameTone = 'p1' | 'p2' | 'accent' | 'gold' | 'diamond';

/**
 * 大厅卡片 + 元信息。放在 `meta.tsx` 里，被 registry **静态**收集，
 * 所以这里不要 import 游戏本体（重逻辑放 `Game.tsx`，按需加载）。
 */
export interface GameMeta {
  title: string;
  /** 卡片上的一句话，10~24 字最佳 */
  tagline: string;
  /** 规则弹窗顶部 / 未来详情页用，可省略 */
  description?: string;
  /**
   * 灵感来源（例如 'UNO'）。填了之后大厅卡片会多一行「受 … 的启发」，
   * 用来交代玩法出处，同时避免和原作混淆。
   */
  inspiredBy?: string;
  /** 例如「单人」「双人同屏」「1–2 人」 */
  players: string;
  /** 单局预期时长（分钟） */
  minutes: number;
  tags: string[];
  /** wip 会在卡片上显示「开发中」角标，但仍可进入 */
  status: 'ready' | 'wip';
  /** 不在大厅列出，只能通过 #/g/<id> 打开（示例 / 调试模块） */
  hidden?: boolean;
  /** 大厅排序，小的在前，默认 100 */
  order?: number;
  /** 卡片与标题用的线条插画（来自 src/kit/icons） */
  art: GlyphComponent;
  tone?: GameTone;
}

/**
 * registry 装配出来的条目。
 *
 * 一个游戏目录里放两个文件即可：
 *   src/games/<id>/meta.tsx   → export const meta（可选 export function Rules）
 *   src/games/<id>/Game.tsx   → export default 组件（收到 GameProps）
 */
export interface GameEntry {
  id: string;
  meta: GameMeta;
  Rules?: ComponentType;
  load: () => Promise<{ default: ComponentType<GameProps> }>;
}
