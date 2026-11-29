import type { GameMeta } from '../types';
import { DoveGlyph } from '../../kit';

function TemplateArt({ className }: { className?: string }) {
  return <DoveGlyph owner={0} className={className} />;
}

/**
 * 复制整个目录 → 改名 → 改这里和 Game.tsx，就多了一款游戏。
 * hidden: true 表示不在大厅展示（示例 / 调试模块都这么处理）。
 */
export const meta: GameMeta = {
  title: '模块自检（示例）',
  tagline: '复制这一份开始做新游戏，只在大厅之外可见。',
  players: '单人',
  minutes: 1,
  tags: ['开发用'],
  status: 'ready',
  hidden: true,
  order: 999,
  art: TemplateArt,
  tone: 'accent',
};

export function Rules() {
  return (
    <>
      <p>
        这是外壳自带的示例模块，用来验证「大厅 → 游戏 → 存档 → 提示条 → 回大厅」整条链路，
        同时作为新游戏的复制模板。
      </p>
      <h3>新增一款游戏的步骤</h3>
      <ol>
        <li>
          复制 <code>src/games/_template/</code> 为 <code>src/games/your-game/</code>；
        </li>
        <li>
          改 <code>meta.tsx</code> 里的标题、一句话简介、人数、时长、标签和 <code>art</code>；
        </li>
        <li>
          在 <code>Game.tsx</code> 里写玩法，纯逻辑可以拆到同目录的 <code>core/</code>;
        </li>
        <li>大厅会自动出现卡片，不需要改任何注册表代码。</li>
      </ol>
      <h3>游戏拿到什么</h3>
      <ul>
        <li>
          <code>api.storage</code>：只属于本游戏的 localStorage 命名空间；
        </li>
        <li>
          <code>api.toast(msg, kind)</code>：底部提示条；
        </li>
        <li>
          <code>api.exit()</code> 与 <code>api.openRules()</code>：回大厅 / 打开规则；
        </li>
        <li>
          <code>api.theme</code>：当前主题，Canvas 场景按它选调色板。
        </li>
      </ul>
    </>
  );
}
