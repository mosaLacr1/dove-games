import { useEffect, useState } from 'react';
import type { ToastKind } from '../games/types';

export interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

type Listener = (items: ToastItem[]) => void;

const MAX_VISIBLE = 4;
const DURATION_MS = 2600;

let items: ToastItem[] = [];
let seq = 0;
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener(items);
}

export function dismissToast(id: number) {
  items = items.filter((item) => item.id !== id);
  emit();
}

/** 任意位置都能调用：toast('已保存', 'success') */
export function toast(message: string, kind: ToastKind = 'info') {
  const id = ++seq;
  items = [...items, { id, message, kind }].slice(-MAX_VISIBLE);
  emit();
  window.setTimeout(() => dismissToast(id), DURATION_MS);
  return id;
}

/** 挂在 App 最外层即可。 */
export function Toaster() {
  const [list, setList] = useState<ToastItem[]>(items);

  useEffect(() => {
    listeners.add(setList);
    setList(items);
    return () => {
      listeners.delete(setList);
    };
  }, []);

  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`toast toast-${item.kind}`}
          onClick={() => dismissToast(item.id)}
        >
          {item.message}
        </button>
      ))}
    </div>
  );
}
