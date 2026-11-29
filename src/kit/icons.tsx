/**
 * 线条画图标库：整套美术风格里**唯一**允许出现 <svg> 的地方。
 *
 * 约定（见 docs/ART_STYLE.md）：
 * - 统一 viewBox="0 0 32 32"，图形留 1~2px 内边距
 * - 全部走 <Glyph> 底座：描边、圆头圆角、无填充、1.6 线宽
 * - 颜色由 CSS 的 currentColor 决定，图标本身不写颜色
 * - 新图标命名 XxxGlyph
 */

export type PlayerId = 0 | 1;

export type TileKind = 'wood' | 'stone' | 'raw_iron_block' | 'gold_block' | 'diamond';

export type ItemId =
  | 'log'
  | 'planks'
  | 'stick'
  | 'crafting_table'
  | 'cobblestone'
  | 'stone'
  | 'furnace'
  | 'raw_iron'
  | 'raw_iron_block'
  | 'gold_block'
  | 'iron_ingot'
  | 'gold_ingot'
  | 'diamond'
  | 'wooden_pickaxe'
  | 'stone_pickaxe'
  | 'iron_pickaxe'
  | 'wooden_sword'
  | 'stone_sword'
  | 'iron_sword'
  | 'diamond_sword'
  | 'iron_helmet'
  | 'iron_chestplate'
  | 'iron_leggings'
  | 'iron_boots'
  | 'shield';

import type { ReactNode } from 'react';

/** 统一的线条画底座：所有图形都用描边绘制，颜色由 CSS 的 currentColor 决定。 */
export function Glyph({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={`glyph ${className ?? ''}`}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/* ============================== 地块 ============================== */

export function TileGlyph({ kind }: { kind: TileKind }) {
  switch (kind) {
    case 'wood':
      return (
        <Glyph className="glyph-wood">
          <rect x="5" y="8.5" width="22" height="7" rx="3.5" />
          <line x1="9" y1="12" x2="24" y2="12" />
          <rect x="5" y="16.5" width="22" height="7" rx="3.5" />
          <line x1="9" y1="20" x2="24" y2="20" />
          <circle cx="8.6" cy="12" r="1.4" />
          <circle cx="8.6" cy="20" r="1.4" />
        </Glyph>
      );
    case 'stone':
      return (
        <Glyph className="glyph-stone">
          <polygon points="7,21 9,11.5 20,8.5 26,15 23,22.5 11.5,24" />
          <line x1="12" y1="13" x2="18.5" y2="18" />
          <line x1="18.5" y1="18" x2="22.5" y2="13.5" />
        </Glyph>
      );
    case 'raw_iron_block':
      return (
        <Glyph className="glyph-iron">
          <rect x="6" y="9" width="20" height="14" rx="2.5" />
          <circle cx="11" cy="14" r="1.4" />
          <circle cx="17" cy="18.5" r="1.4" />
          <circle cx="21.5" cy="13.5" r="1.2" />
          <circle cx="19.5" cy="20" r="1" />
        </Glyph>
      );
    case 'gold_block':
      return (
        <Glyph className="glyph-gold">
          <rect x="6" y="9" width="20" height="14" rx="2.5" />
          <rect x="9.5" y="12" width="13" height="8" rx="1.2" />
          <line x1="9.5" y1="20" x2="16" y2="12" />
        </Glyph>
      );
    case 'diamond':
      return (
        <Glyph className="glyph-diamond">
          <polygon points="16,5 26,15 16,27 6,15" />
          <line x1="6" y1="15" x2="26" y2="15" />
          <line x1="16" y1="5" x2="11" y2="15" />
          <line x1="16" y1="5" x2="21" y2="15" />
        </Glyph>
      );
    default:
      return null;
  }
}

/* ============================== 物品 ============================== */

const PICKAXE = (
  <>
    <path d="M8 25l11-13" />
    <path d="M13 6c6 1 10 5 11 11-4-2-7-2-11 0-2-4-2-7 0-11z" />
  </>
);

const SWORD = (
  <>
    <path d="M23 7l3-2-1 4-12 12-3-3z" />
    <path d="M9 19l4 4" />
    <path d="M7 25l4-4" />
  </>
);

function armorShape(item: ItemId) {
  switch (item) {
    case 'iron_helmet':
      return (
        <>
          <path d="M9 20v-4a7 7 0 0 1 14 0v4" />
          <path d="M9 20h14" />
          <path d="M14 13h4" />
        </>
      );
    case 'iron_boots':
      return (
        <>
          <path d="M10 9h4v9l6 3v3H10z" />
          <path d="M14 18h6" />
        </>
      );
    case 'iron_leggings':
      return (
        <>
          <path d="M10 7h12v8l-4 10h-2l-1-6h-2l-1 6h-2z" />
        </>
      );
    default:
      return (
        <>
          <path d="M9 8l7-2 7 2v8c0 5-3 8-7 11-4-3-7-6-7-11z" />
          <path d="M16 6v20" />
        </>
      );
  }
}

export function ItemGlyph({ item }: { item: ItemId }) {
  switch (item) {
    case 'log':
      return (
        <Glyph className="glyph-wood">
          <rect x="5" y="10" width="22" height="12" rx="4" />
          <ellipse cx="9.5" cy="16" rx="2.6" ry="4" />
          <circle cx="9.5" cy="16" r="1" />
        </Glyph>
      );
    case 'planks':
      return (
        <Glyph className="glyph-wood">
          <rect x="5" y="7" width="22" height="5" rx="1" />
          <rect x="5" y="14" width="22" height="5" rx="1" />
          <rect x="5" y="21" width="22" height="5" rx="1" />
        </Glyph>
      );
    case 'stick':
      return (
        <Glyph className="glyph-wood">
          <path d="M9 25L23 7" />
          <path d="M7 23l4 4" />
        </Glyph>
      );
    case 'crafting_table':
      return (
        <Glyph className="glyph-wood">
          <rect x="5" y="8" width="22" height="16" rx="2" />
          <line x1="5" y1="16" x2="27" y2="16" />
          <line x1="12" y1="8" x2="12" y2="24" />
          <line x1="20" y1="8" x2="20" y2="24" />
        </Glyph>
      );
    case 'cobblestone':
      return (
        <Glyph className="glyph-stone">
          <path d="M6 18c0-3 2-6 6-6s6 3 6 6-2 5-6 5-6-2-6-5z" />
          <path d="M17 22c0-3 2-5 5-5s5 2 5 5-2 4-5 4-5-1-5-4z" />
        </Glyph>
      );
    case 'stone':
      return (
        <Glyph className="glyph-stone">
          <rect x="6" y="9" width="20" height="15" rx="2" />
          <line x1="6" y1="15" x2="26" y2="15" />
        </Glyph>
      );
    case 'furnace':
      return (
        <Glyph className="glyph-stone">
          <rect x="6" y="7" width="20" height="19" rx="2" />
          <rect x="11" y="15" width="10" height="7" rx="1" />
          <line x1="11" y1="11" x2="21" y2="11" />
        </Glyph>
      );
    case 'raw_iron':
      return (
        <Glyph className="glyph-iron">
          <path d="M8 20l3-7 7-3 6 5-2 8-8 2z" />
          <circle cx="13" cy="15" r="1.1" />
          <circle cx="19" cy="18" r="1.1" />
        </Glyph>
      );
    case 'raw_iron_block':
    case 'gold_block':
      return (
        <Glyph className={item === 'gold_block' ? 'glyph-gold' : 'glyph-iron'}>
          <rect x="6" y="9" width="20" height="14" rx="2" />
          <rect x="10" y="13" width="12" height="6" rx="1" />
        </Glyph>
      );
    case 'iron_ingot':
    case 'gold_ingot':
      return (
        <Glyph className={item === 'gold_ingot' ? 'glyph-gold' : 'glyph-iron'}>
          <path d="M9 21l3-10h10l3 10z" />
          <line x1="11.5" y1="17" x2="22.5" y2="17" />
        </Glyph>
      );
    case 'diamond':
      return (
        <Glyph className="glyph-diamond">
          <polygon points="16,5 26,15 16,27 6,15" />
          <line x1="6" y1="15" x2="26" y2="15" />
        </Glyph>
      );
    case 'wooden_pickaxe':
    case 'stone_pickaxe':
    case 'iron_pickaxe':
      return (
        <Glyph
          className={
            item === 'iron_pickaxe' ? 'glyph-iron' : item === 'stone_pickaxe' ? 'glyph-stone' : 'glyph-wood'
          }
        >
          {PICKAXE}
        </Glyph>
      );
    case 'wooden_sword':
    case 'stone_sword':
    case 'iron_sword':
    case 'diamond_sword':
      return (
        <Glyph
          className={
            item === 'diamond_sword'
              ? 'glyph-diamond'
              : item === 'iron_sword'
                ? 'glyph-iron'
                : item === 'stone_sword'
                  ? 'glyph-stone'
                  : 'glyph-wood'
          }
        >
          {SWORD}
        </Glyph>
      );
    case 'iron_helmet':
    case 'iron_chestplate':
    case 'iron_leggings':
    case 'iron_boots':
      return <Glyph className="glyph-iron">{armorShape(item)}</Glyph>;
    case 'shield':
      return (
        <Glyph className="glyph-iron">
          <path d="M16 4l11 3.6V16c0 6.6-4.6 10.8-11 13.2C9.6 26.8 5 22.6 5 16V7.6z" />
          <path d="M16 9.5v13" />
          <path d="M9.6 13.6h12.8" />
        </Glyph>
      );
    default:
      return <Glyph>{<rect x="8" y="8" width="16" height="16" rx="3" />}</Glyph>;
  }
}

/* ============================== 斑鸠 ============================== */

/** 标题页 / 大厅主视觉的装饰性大斑鸠（320×120，线条与图标同源）。 */
export function TitleDoveArt({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 320 120"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M40 78c18-6 30-18 38-32 5-9 14-14 24-14 12 0 21 9 21 21 0 7-3 13-8 17l12 8-17 4c-5 12-17 20-31 20-18 0-33-11-39-24z" />
      <circle cx="119" cy="45" r="6" />
      <path d="M126 41l12 3-12 4" />
      <path d="M60 66c-9 4-15 12-17 21" />
      <path d="M52 78l-16 9 5-16" />
    </svg>
  );
}

export function DoveGlyph({ owner, className }: { owner: PlayerId; className?: string }) {
  return (
    <svg
      className={`glyph dove-glyph ${owner === 0 ? 'dove-p1' : 'dove-p2'} ${className ?? ''}`}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="15" cy="19" rx="8" ry="5.5" />
      <circle cx="22.5" cy="12" r="3.4" />
      <polygon points="25.5,11 29.5,12.4 25.5,13.8" />
      <path d="M11 16c-2.5 1-4 3-4.5 5.5" />
      <path d="M8 22l-4 2.5 1.5-4.5" />
      <path d="M13 20c1.5 1.5 4 2 6 1" />
    </svg>
  );
}

/* ============================== 界面符号 ============================== */

export function BackGlyph() {
  return (
    <Glyph>
      <path d="M25 16H8" />
      <path d="M14 9l-7 7 7 7" />
    </Glyph>
  );
}

export function PlayGlyph() {
  return (
    <Glyph>
      <path d="M12 8.5l12 7.5-12 7.5z" />
    </Glyph>
  );
}

export function RulesGlyph() {
  return (
    <Glyph>
      <path d="M6 7.5h8.5a2.5 2.5 0 0 1 2.5 2.5v15a2 2 0 0 0-2-2H6z" />
      <path d="M26 7.5h-8.5A2.5 2.5 0 0 0 15 10v15a2 2 0 0 1 2-2h9z" />
    </Glyph>
  );
}

export function SunGlyph() {
  return (
    <Glyph>
      <circle cx="16" cy="16" r="6" />
      <path d="M16 3.5v3M16 25.5v3M3.5 16h3M25.5 16h3" />
      <path d="M7.2 7.2l2.1 2.1M22.7 22.7l2.1 2.1M24.8 7.2l-2.1 2.1M9.3 22.7l-2.1 2.1" />
    </Glyph>
  );
}

export function MoonGlyph() {
  return (
    <Glyph>
      <path d="M23 19.5A9 9 0 0 1 12.5 9a9 9 0 1 0 10.5 10.5z" />
    </Glyph>
  );
}

export function PlusGlyph() {
  return (
    <Glyph>
      <path d="M16 7v18M7 16h18" />
    </Glyph>
  );
}

export function ClockGlyph() {
  return (
    <Glyph>
      <circle cx="16" cy="16" r="10" />
      <path d="M16 10v6.5l4.5 2.5" />
    </Glyph>
  );
}

export function UsersGlyph() {
  return (
    <Glyph>
      <circle cx="13" cy="12" r="4.2" />
      <path d="M5.5 25c.8-4.2 3.8-6.6 7.5-6.6s6.7 2.4 7.5 6.6" />
      <path d="M21 8.4a4 4 0 0 1 0 7.4" />
      <path d="M23 18.6c2.1 1 3.3 3.1 3.5 6.4" />
    </Glyph>
  );
}

export function CardsGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <rect x="10" y="5.5" width="14" height="18" rx="2.5" />
      <path d="M8 9.5v13a2.5 2.5 0 0 0 2.5 2.5h9" />
      <path d="M14 11.5h6M14 15.5h6" />
    </Glyph>
  );
}

/** 弓：弧 + 弦 + 一支箭 */
export function BowGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M11 5c7 4 7 18 0 22" />
      <path d="M11 5l0 22" />
      <path d="M11 16h13" />
      <path d="M21 13l4 3-4 3" />
    </Glyph>
  );
}

/** 浮萍：一片带缺口的叶子 */
export function DuckweedGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M16 6c6 2 9 6 9 10s-4 9-9 10c-5-1-9-6-9-10s3-8 9-10z" />
      <path d="M16 6v20" />
      <path d="M8 16h16" />
    </Glyph>
  );
}

/** 隔板：一块立在边上的板 */
export function WallGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M7 24V9" />
      <path d="M7 9l9-3v15" />
      <path d="M16 6l9 3v15" />
      <path d="M7 24h18" />
    </Glyph>
  );
}

/** 障碍物：一块石头 */
export function RockGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M8 23c-2-4 0-9 4-11 3-2 7-3 10 0 3 2 4 6 2 10-2 3-6 4-9 4s-6-1-7-3z" />
      <path d="M12 16c2 1 3 3 3 6" />
      <path d="M19 13c-1 2-1 3 1 5" />
    </Glyph>
  );
}

/** 生命：一滴血 */
export function HeartGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M16 26s-9-5.5-9-11a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 5.5-9 11-9 11z" />
    </Glyph>
  );
}

/** 锁：被固定住、推不动的方块 */
export function LockGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <rect x="8" y="14" width="16" height="12" rx="3" />
      <path d="M11.5 14v-3.2a4.5 4.5 0 0 1 9 0V14" />
      <path d="M16 19v3.5" />
    </Glyph>
  );
}

/** 溢出：几行方块被推出边界 */
export function OverflowGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <rect x="5" y="6.5" width="20" height="5.5" rx="2" />
      <rect x="5" y="14.5" width="20" height="5.5" rx="2" />
      <path d="M5 26h11" />
      <path d="M22.5 23.5l3.5 3.5-3.5 3.5" />
      <path d="M15 23.5h4" />
    </Glyph>
  );
}

/* ============================== 最后一张牌 ============================== */
/*
 * 牌面符号沿用线条画底子：一个符号一张牌，
 * 颜色一律由外层的 currentColor / --card 决定。
 */

/** 禁止（跳过）：一个圆圈加一道斜杠 */
export function SkipGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <circle cx="16" cy="16" r="9.5" />
      <path d="M9.3 22.7L22.7 9.3" />
    </Glyph>
  );
}

/** 反转：上下两支反向的箭头 */
export function ReverseGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M7 12h16" />
      <path d="M19.5 8.5L23 12l-3.5 3.5" />
      <path d="M25 20H9" />
      <path d="M12.5 16.5L9 20l3.5 3.5" />
    </Glyph>
  );
}

/** 抽牌（+2 / +4）：一张牌上压一个加号 */
export function DrawGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <rect x="9" y="6.5" width="14" height="19" rx="2.5" />
      <path d="M16 11.5v7" />
      <path d="M12.5 15h7" />
    </Glyph>
  );
}

/** 变色：一个圆分成四格 */
export function WildGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <circle cx="16" cy="16" r="9.5" />
      <path d="M16 6.5v19" />
      <path d="M6.5 16h19" />
    </Glyph>
  );
}

/** 最后一张：两张叠着的牌，上面写个 1 */
export function LastCardGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <rect x="5.5" y="8" width="12.5" height="17" rx="2.4" transform="rotate(-9 11.75 16.5)" />
      <rect x="13" y="6.5" width="13" height="18" rx="2.5" />
      <path d="M18.4 11.5l1.9-1.2V20" />
    </Glyph>
  );
}

/* ============================== 一页任务 ============================== */
/*
 * 斑鸠版《一页任务》的角色与道具。
 * 斑鸠的底子统一是「椭圆身子 + 圆头 + 三角喙 + 一道翅膀弧 + 三根尾羽」，
 * 再用披风 / 冠 / 兜帽 / 药瓶 / 帽子区分身份。
 */

const DOVE_BODY = (
  <>
    <ellipse cx="15" cy="19" rx="8" ry="5.5" />
    <circle cx="22.5" cy="12" r="3.4" />
    <polygon points="25.4,10.8 29.4,12.2 25.4,13.6" />
    <path d="M11 16c-2.5 1-4 3-4.5 5.5" />
    <path d="M8 22l-4 2.5 1.5-4.5" />
  </>
);

/** 英雄斑鸠：披一条小披风，胸口一道领巾 */
export function DoveHeroGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      {DOVE_BODY}
      <path d="M9 17c-2 3-2.5 6-2 9 2-1 3.5-2.5 5-4" />
      <path d="M17 21c1.5 1.2 3.5 1.2 5 0" />
      <path d="M12 16.5c1.5 1.2 3.5 1.6 5.5 1" />
    </Glyph>
  );
}

/** 捣蛋鸟（小怪）：翘起的呆毛 + 生气的眉 */
export function DoveMinionGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      {DOVE_BODY}
      <path d="M21.5 8.6c.5-1.6 1.4-2.6 2.6-3.1-.4 1.4-.3 2.6.4 3.6" />
      <path d="M21 10.6l1.6 1" />
    </Glyph>
  );
}

/** 大斑鸠（Boss）：王冠 + 张开的翅膀 */
export function DoveBossGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <ellipse cx="15" cy="20" rx="7.5" ry="5" />
      <circle cx="22" cy="13.5" r="3.2" />
      <polygon points="24.8,12.4 28.6,13.7 24.8,15" />
      <path d="M19.6 9.4l1.4-2.6 1.6 2 1.8-1.8.6 3.2" />
      <path d="M8 17c-2.6-2.4-4.4-5.2-5-8.4 2.6 1.4 4.8 3.4 6.4 5.8" />
      <path d="M8 17c1.4 3 2.4 5.6 2.8 8.2" />
      <path d="M6 24l-3.4 2.6 1-4.4" />
    </Glyph>
  );
}

/** 书记斑鸠：兜帽 + 一卷文书 */
export function DoveScribeGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      {DOVE_BODY}
      <path d="M18.6 9.6c1.6-1.4 4-1.6 5.6-.4 1 3.4.4 5.6-1.6 6.6" />
      <rect x="5" y="22" width="9" height="6" rx="1.4" />
      <path d="M7 24.4h5" />
      <path d="M7 26h5" />
    </Glyph>
  );
}

/** 药师斑鸠：围裙 + 一只小药瓶 */
export function DoveApothecaryGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      {DOVE_BODY}
      <path d="M11.5 21.5c2 2 5 2 7 0" />
      <path d="M22.6 18.4h3.2l1.2 4.6h-5.6z" />
      <path d="M24.2 18.4v-2.2h1.2" />
    </Glyph>
  );
}

/** 流浪斑鸠商人：宽檐帽 + 挎包 */
export function DoveTraderGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      {DOVE_BODY}
      <path d="M18.4 10.6c.6-2.2 2.6-3.6 4.8-3.2 1.4.8 2.2 2 2.4 3.4" />
      <path d="M17.8 11.4h10.6" />
      <rect x="5.6" y="22.4" width="6.4" height="5.6" rx="1.4" />
      <path d="M5.6 24h6.4" />
    </Glyph>
  );
}

/** 金币：叠起来的两枚 */
export function GoldGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <ellipse cx="16" cy="12" rx="7.5" ry="3.4" />
      <path d="M8.5 12v4c0 1.9 3.4 3.4 7.5 3.4s7.5-1.5 7.5-3.4v-4" />
      <path d="M8.5 17.4v3.6c0 1.9 3.4 3.4 7.5 3.4s7.5-1.5 7.5-3.4v-3.6" />
    </Glyph>
  );
}

/** 宝箱：大胜才打开的那只 */
export function ChestGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M5 14c0-2.8 4.9-5 11-5s11 2.2 11 5v3H5z" />
      <rect x="5" y="17" width="22" height="9" rx="2" />
      <path d="M13.6 17v4.4h4.8V17" />
      <path d="M5 17h22" />
    </Glyph>
  );
}

/** 重掷：一根回环箭头 */
export function RerollGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M8 19a8 8 0 0 1 13.6-6.4" />
      <path d="M22.6 8.4v4.6h-4.6" />
      <path d="M24 13a8 8 0 0 1-13.6 6.4" />
      <path d="M9.4 23.6V19h4.6" />
    </Glyph>
  );
}

/** 力量：交叉的两把短剑 */
export function StrengthGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M8 24l9-9" />
      <path d="M6.5 20.5l5 5" />
      <path d="M17 15l7-9" />
      <path d="M24 15l3.5-3.5" />
      <path d="M8 24l-2 2" />
    </Glyph>
  );
}

/** 精准：靶心 */
export function AccuracyGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <circle cx="16" cy="16" r="9.5" />
      <circle cx="16" cy="16" r="5" />
      <circle cx="16" cy="16" r="1.2" />
    </Glyph>
  );
}

/** 骰子：一颗六面骰 */
export function DiceGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <rect x="6" y="6" width="20" height="20" rx="4.5" />
      <circle cx="11.5" cy="11.5" r="1.3" />
      <circle cx="20.5" cy="11.5" r="1.3" />
      <circle cx="16" cy="16" r="1.3" />
      <circle cx="11.5" cy="20.5" r="1.3" />
      <circle cx="20.5" cy="20.5" r="1.3" />
    </Glyph>
  );
}

/** 卷轴：书记卖的东西 */
export function ScrollGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M8 8h14a3 3 0 0 1 3 3v13H11a3 3 0 0 1-3-3z" />
      <path d="M8 21a3 3 0 0 1 3-3h14" />
      <path d="M12 11h8" />
      <path d="M12 15h6" />
    </Glyph>
  );
}

/** 药剂：药师卖的东西 */
export function PotionGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M13 6h6" />
      <path d="M14 6v5.2L9.6 21a3 3 0 0 0 2.7 4.2h7.4a3 3 0 0 0 2.7-4.2L18 11.2V6" />
      <path d="M11.2 19.4h9.6" />
    </Glyph>
  );
}

/** 钱袋：装金币的袋子 */
export function PurseGlyph({ className }: { className?: string }) {
  return (
    <Glyph className={className}>
      <path d="M12 10c-3.4 2-5.4 5.6-5.4 9.4C6.6 23.4 10.8 26 16 26s9.4-2.6 9.4-6.6c0-3.8-2-7.4-5.4-9.4" />
      <path d="M12 10h8" />
      <path d="M13 10V7h6v3" />
      <path d="M16 15.4v5" />
    </Glyph>
  );
}
