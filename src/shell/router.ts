import { useEffect, useState } from 'react';

export type Route = { name: 'lobby' } | { name: 'game'; id: string };

/** `#/g/<id>` → 游戏；其余一律回大厅。 */
export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').trim();
  const match = /^g\/([^/?#]+)$/.exec(clean);
  if (!match) return { name: 'lobby' };
  let id = match[1];
  try {
    id = decodeURIComponent(id);
  } catch {
    /* 非法编码就当原样 */
  }
  return id ? { name: 'game', id } : { name: 'lobby' };
}

export function navigate(hash: string) {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
}

export function goLobby() {
  navigate('#/');
}

export function goGame(id: string) {
  navigate(`#/g/${encodeURIComponent(id)}`);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
