import type { ComponentType } from 'react';
import type { GameEntry, GameMeta, GameProps } from './types';

/**
 * 游戏注册表：**不需要手写 import**。
 *
 * 约定：`src/games/<id>/meta.tsx`（元信息）+ `src/games/<id>/Game.tsx`（本体）。
 * meta 走 eager glob（大厅立刻能用），Game 走 lazy glob（进游戏才下载）。
 * 目录名以 `_` 开头也会被收集，但要自己在 meta 里标 `hidden: true`。
 */

type MetaModule = { meta: GameMeta; Rules?: ComponentType };
type GameModule = { default: ComponentType<GameProps> };

const metaModules = import.meta.glob<MetaModule>('./*/meta.tsx', { eager: true });
const gameModules = import.meta.glob<GameModule>('./*/Game.tsx');

function idFromPath(path: string): string | null {
  const match = /^\.\/([^/]+)\/meta\.tsx$/.exec(path);
  return match ? match[1] : null;
}

function buildEntries(): GameEntry[] {
  const entries: GameEntry[] = [];

  for (const [path, mod] of Object.entries(metaModules)) {
    const id = idFromPath(path);
    if (!id) continue;

    const loader = gameModules[`./${id}/Game.tsx`];
    if (!loader) {
      console.warn(`[games] 缺少 src/games/${id}/Game.tsx，已跳过该游戏`);
      continue;
    }
    if (!mod.meta) {
      console.warn(`[games] src/games/${id}/meta.tsx 没有导出 meta，已跳过该游戏`);
      continue;
    }

    entries.push({ id, meta: mod.meta, Rules: mod.Rules, load: loader });
  }

  return entries.sort((a, b) => {
    const orderDiff = (a.meta.order ?? 100) - (b.meta.order ?? 100);
    return orderDiff !== 0 ? orderDiff : a.meta.title.localeCompare(b.meta.title, 'zh-Hans-CN');
  });
}

/** 全部游戏（含 hidden）。 */
export const allGames: GameEntry[] = buildEntries();

/** 大厅里展示的游戏。 */
export const lobbyGames: GameEntry[] = allGames.filter((entry) => !entry.meta.hidden);

export function findGame(id: string): GameEntry | undefined {
  return allGames.find((entry) => entry.id === id);
}

export function isPlayable(entry: GameEntry): boolean {
  return typeof entry.load === 'function';
}
