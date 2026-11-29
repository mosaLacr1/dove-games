# 新增一款游戏

外壳按约定自动装配游戏：**加一个目录就多一张卡片，不改任何注册表代码**。
这份文档是契约本身，改外壳之前先读它。

---

## 1. 最小目录

```
src/games/<id>/
  meta.tsx     卡片元信息 + 可选的规则组件
  Game.tsx     游戏本体（default export）
```

`<id>` 就是 URL 里的 id：`#/g/<id>`。用 kebab-case（`dove-duel`）；以 `_` 开头也可以，
但要在 meta 里自己标 `hidden: true`（示例 / 调试模块的惯例）。

想更规整一点（推荐）：

```
src/games/<id>/
  meta.tsx        元信息（eager 收集，不引入重逻辑）
  Game.tsx        界面外壳（lazy，进游戏才下载）
  core.ts         纯规则：不 import React，可直接单测
  core.test.ts    规则测试
  <id>.css        本游戏样式，由 Game.tsx import
```

---

## 2. `meta.tsx`

```tsx
import type { GameMeta } from '../types';
import { CardsGlyph } from '../../kit';

export const meta: GameMeta = {
  title: '斑鸠翻牌',
  tagline: '翻开两张凑成一对，记性越好，用时越短。',
  players: '单人', // '单人' | '双人同屏' | '1–2 人'
  minutes: 3,
  tags: ['记忆', '休闲'],
  status: 'ready', // 'wip' 显示「开发中」角标
  order: 10, // 大厅排序，小的在前
  art: CardsGlyph, // 卡片插画：src/kit 里的图标组件
  tone: 'diamond', // 'p1' | 'p2' | 'accent' | 'gold' | 'diamond'
};

/** 可选：顶栏「规则」按钮打开的内容 */
export function Rules() {
  return (
    <>
      <p>一段话讲清楚这是什么游戏。</p>
      <h3>怎么玩</h3>
      <ol><li>…</li></ol>
    </>
  );
}
```

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `title` | ✅ | 卡片标题、顶栏标题、`document.title` |
| `tagline` | ✅ | 一行简介，卡片上显示，建议 10–24 字 |
| `inspiredBy` | — | 灵感来源，填了之后卡片上多一行「受 … 的启发」（原作名请勿直接当标题用） |
| `players` | ✅ | 人数描述，纯展示 |
| `minutes` | ✅ | 单局预期时长（分钟），纯展示 |
| `tags` | ✅ | 卡片底部最多显示 2 个 |
| `status` | ✅ | `ready` / `wip` |
| `art` | ✅ | `(props: { className?: string }) => JSX`，统一走 `src/kit` 的图标 |
| `description` | — | 给以后详情页 / 规则弹窗用 |
| `order` | — | 大厅排序，默认 100 |
| `hidden` | — | `true` 不进大厅，只能直接访问 `#/g/<id>` |
| `tone` | — | 卡片主色，默认 `p1` |

**注意**：`meta.tsx` 会被 **eager** 收集（大厅要立刻拿到标题和插画），
所以不要在这里 import 游戏本体、大 JSON、Canvas 绘制代码。重的东西放 `Game.tsx`。

`Rules` 里可以写标题、段落、列表、表格（样式在 `.prose` 下），不用自己写样式。

---

## 3. `Game.tsx`

```tsx
import './my-game.css';
import type { GameProps } from '../types';

export default function MyGame({ api }: GameProps) {
  return (
    <div className="panel">
      <h2>…</h2>
      <button type="button" className="btn btn-primary" onClick={() => api.exit()}>
        回大厅
      </button>
    </div>
  );
}
```

游戏只拿到 props，不碰 `location.hash`、不碰 `localStorage` 原生 key、不自己渲染顶栏：

| api | 用途 |
| --- | --- |
| `api.id` | 游戏 id（目录名） |
| `api.exit()` | 回大厅 |
| `api.openRules()` | 打开规则弹窗（没写 `Rules` 时无效果） |
| `api.toast(msg, kind)` | 底部提示条，`kind`: `info` / `success` / `warn` / `error` |
| `api.storage` | 本游戏专属存档：`load(key, fallback)` / `save(key, value)` / `remove(key)` / `clear()` |
| `api.theme` | 当前主题，Canvas 场景按它选调色板 |

外壳已经处理：

- 顶栏「← 大厅」「规则」「主题切换」，移动端自适应；
- 首次进入时 `Suspense` 占位（`Game.tsx` 是 lazy 加载的，会单独出一个 chunk）；
- 单个游戏抛异常时 `GameErrorBoundary` 接住，外壳和其他游戏不受影响；
- 记录「最近在玩」，大厅显示「继续上次」；
- `<html data-theme>` 与 `localStorage` 主题持久化。

### 存档约定

- 一律走 `api.storage`，key 用语义名（`bests`、`save.v1`），别自己拼前缀。
- 需要版本迁移就自己带 `version` 字段；外壳只保证 JSON 序列化，不做迁移。
- 大对象别每次操作都 `save`，按需存（例如一局结束、换难度时）。

### 纯逻辑放 `core.ts`

界面只负责画，规则放纯函数，这样才能写测试、也方便以后换皮：

```ts
// core.ts —— 不 import react / 不碰 window
export function step(state: State, action: Action): State { … }
```

```ts
// core.test.ts
import { describe, it, expect } from 'vitest';
describe('规则', () => {
  it('…', () => { expect(step(initial, act)).toEqual(…) });
});
```

随机性要可复现时，把 `rng: () => number` 当参数传进来（`memory/core.ts` 里的 `mulberry32` 是现成例子），
不要在纯函数里直接 `Math.random()` 之后写测试。

---

## 4. 样式

- 样式放**游戏目录内**（`src/games/<id>/<id>.css`），由 `Game.tsx` import：
  这样它随游戏的 chunk 一起按需加载，不会拖慢大厅。
- 只许引用令牌：`var(--p1)`、`var(--panel)`、`var(--radius-md)`、`var(--font-mono)`…
  裸 `#rrggbb` 会被 `npm run lint:style` 拦下（白名单只有 `tokens.css` 和 `kit/icons.tsx`）。
- 需要新颜色 → 加到 `tokens.css` 并且 **light / dark 两套都写**。
- 复用 `base.css` 的 `.btn` / `.panel` / `.badge` / `.chip` / `.toast`；
  组合不够用时再在游戏自己的 css 里补。
- 动效：过渡 0.12–0.2s；循环动画只有 `pulse`；尊重 `prefers-reduced-motion`（已在 `base.css` 全局处理）。

### Canvas 场景

按 `docs/ART_STYLE.md` §4：定义 `Palette` 接口，写 `PALETTES.light` / `PALETTES.dark`，
字段一一对应，由 `api.theme` 选择；分层绘制（天空 → 远景 → 地面 → 角色 → 特效），线宽 1.5–3，
不用阴影模糊。Canvas 绘制文件可以加进守卫白名单（它本质是调色板，不是业务样式）。

---

## 5. 图片 / 音频

- 图标一律进 `src/kit/icons.tsx`（组件里禁止内联 `<svg>`）。
- 位图素材放 `public/`（`<img src="./art/xxx.png" />`，注意 `base: './'` 的相对路径）。
- 音频放 `public/`，用 `new Audio('./sfx/x.mp3')`；注意移动端需要用户手势后才能播。

---

## 6. 检查清单

加完游戏跑一遍：

```bash
npm run typecheck   # meta 字段齐全、GameProps 对得上
npm test            # 你写的 core 测试 + 注册表契约测试
npm run lint:style  # 没有裸色值 / 内联 svg / 非令牌字体
npm run build       # 能出包（Game 会单独切 chunk）
```

然后手动过一遍：

- [ ] 大厅出现卡片，标题 / 简介 / 人数 / 时长 / 标签都对
- [ ] 点卡片能进，刷新 URL 还能直接进（`#/g/<id>`）
- [ ] 顶栏「← 大厅」能回，浏览器的前进 / 后退也正常
- [ ] 有 `Rules` 时「规则」按钮能开，Esc 能关
- [ ] 深浅两套主题都可读（尤其卡片、面板、按钮）
- [ ] 手机宽度（390px）不横向滚动
- [ ] 一局结束后刷新页面，存档还在（如果做了存档）
- [ ] 故意在 `Game.tsx` 里 `throw new Error('x')`，看到兜底面板而不是白屏

---

## 7. 常见问题

**Q：游戏里要不要自己做「返回」按钮？**
不用，顶栏已经有了。但结算界面放一个「回大厅」通常更顺手，可以调 `api.exit()`。

**Q：两个游戏能互相跳转吗？**
用 `import { goGame } from '../../shell/router'`，传游戏 id。跨游戏存档请各自走 `api.storage`。

**Q：能做双人同屏吗？**
能，外壳不限制人数；`players` 只是展示文案。键盘输入请在 `Game.tsx` 里自己监听，
注意在输入框聚焦时别抢键（`event.target` 判断）。

**Q：能加载远程数据 / 联网对战吗？**
外壳不管，但注意本项目定位是本机小合集：没有后端、没有账号，联网部分要自己想清楚失败降级。

**Q：大厅想加分类 / 搜索怎么办？**
在 `Lobby.tsx` 里对 `lobbyGames` 做过滤即可；不要改 `registry.ts` 的职责。
游戏多了以后再考虑懒加载 meta 之外的东西。
