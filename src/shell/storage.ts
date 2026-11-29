import type { GameStorage } from '../games/types';

const ROOT = 'dove.collection';
const LAST_GAME_KEY = `${ROOT}.last-game`;

function safeRead(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWrite(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 隐私模式 / 配额满：静默降级为「这一局不存档」 */
  }
}

/** 每个游戏一个命名空间，互不串档。 */
export function createGameStorage(gameId: string): GameStorage {
  const prefix = `${ROOT}.game.${gameId}.`;

  return {
    load<T>(key: string, fallback: T): T {
      const raw = safeRead(prefix + key);
      if (raw === null) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    save<T>(key: string, value: T): void {
      safeWrite(prefix + key, JSON.stringify(value));
    },
    remove(key: string): void {
      try {
        localStorage.removeItem(prefix + key);
      } catch {
        /* noop */
      }
    },
    clear(): void {
      try {
        const keys: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i);
          if (key && key.startsWith(prefix)) keys.push(key);
        }
        for (const key of keys) localStorage.removeItem(key);
      } catch {
        /* noop */
      }
    },
  };
}

/** 大厅顶部的「继续上次那局」。 */
export function rememberGame(gameId: string) {
  safeWrite(LAST_GAME_KEY, gameId);
}

export function lastGameId(): string | null {
  return safeRead(LAST_GAME_KEY);
}
