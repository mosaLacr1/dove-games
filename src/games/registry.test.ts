import { describe, expect, it } from 'vitest';
import { allGames, findGame, lobbyGames } from './registry';

describe('游戏注册表', () => {
  it('至少装配出一款游戏', () => {
    expect(allGames.length).toBeGreaterThan(0);
  });

  it('id 唯一', () => {
    const ids = allGames.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每款游戏的元信息完整、能加载', () => {
    for (const entry of allGames) {
      expect(entry.id).toMatch(/^_?[a-z][a-z0-9-]*$/i);
      expect(entry.meta.title.trim().length).toBeGreaterThan(0);
      expect(entry.meta.tagline.trim().length).toBeGreaterThan(0);
      expect(entry.meta.players.trim().length).toBeGreaterThan(0);
      expect(entry.meta.minutes).toBeGreaterThan(0);
      expect(Array.isArray(entry.meta.tags)).toBe(true);
      expect(typeof entry.meta.art).toBe('function');
      expect(typeof entry.load).toBe('function');
    }
  });

  it('hidden 的游戏不出现在大厅', () => {
    for (const entry of lobbyGames) {
      expect(entry.meta.hidden).not.toBe(true);
    }
  });

  it('findGame 能找到与找不到都符合预期', () => {
    const first = allGames[0];
    expect(first).toBeDefined();
    if (!first) return;
    expect(findGame(first.id)?.id).toBe(first.id);
    expect(findGame('no-such-game')).toBeUndefined();
  });
});
