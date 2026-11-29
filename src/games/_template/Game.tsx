import { useState } from 'react';
import type { GameProps } from '../types';

const COUNTER_KEY = 'counter';

/**
 * 示例游戏：验证 api 的每一项能力都能用。
 * 真正做游戏时，把这一份换成你的界面即可。
 */
export default function TemplateGame({ api }: GameProps) {
  const [count, setCount] = useState(() => api.storage.load<number>(COUNTER_KEY, 0));

  const bump = (delta: number) => {
    const next = count + delta;
    setCount(next);
    api.storage.save(COUNTER_KEY, next);
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>模块自检</h2>
        <span className="badge badge-active">示例</span>
        <span className="small muted">只有通过 #/g/_template 才能进入</span>
      </div>

      <p className="muted">
        当前主题：<code>{api.theme}</code>。下面这个计数存在本游戏自己的命名空间里，刷新后还在。
      </p>

      <p className="template-counter">{count}</p>

      <div className="template-row">
        <button type="button" className="btn btn-primary btn-small" onClick={() => bump(1)}>
          加一
        </button>
        <button type="button" className="btn btn-small" onClick={() => bump(-1)}>
          减一
        </button>
        <button
          type="button"
          className="btn btn-small btn-ghost"
          onClick={() => {
            api.storage.remove(COUNTER_KEY);
            setCount(0);
            api.toast('存档已清空', 'warn');
          }}
        >
          清空存档
        </button>
      </div>

      <div className="template-row">
        <button type="button" className="btn btn-small" onClick={() => api.toast('这是一条普通提示')}>
          普通提示
        </button>
        <button type="button" className="btn btn-small" onClick={() => api.toast('成功了', 'success')}>
          成功提示
        </button>
        <button type="button" className="btn btn-small" onClick={() => api.openRules()}>
          打开规则
        </button>
        <button type="button" className="btn btn-small" onClick={() => api.exit()}>
          回大厅
        </button>
      </div>
    </div>
  );
}
