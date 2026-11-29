# 美术规范 · Art Style Guide

> 这套线条画风格不是"感觉"，是可以照着做的规则集合。
> 本文 + `src/ui/styles/tokens.css` + `src/ui/icons.tsx` + `/gallery.html` 四件东西合起来，就是视觉契约。
> 换新游戏时，只要这四个还在，风格就不会漂。

## 0. 为什么需要它

风格漂移几乎总是来自同一批小事：某个页面顺手写了个 `#333`，某个图标用了 `stroke-width: 2`，某个面板圆角变成 `8px`，某个场景加了渐变填充。单看都合理，攒起来就"不像同一款游戏"。

所以这里的做法是：**把视觉决定从代码里抽出来 → 放进令牌和图标库 → 用画廊做可视化对照 → 用 CI 拦住违规**。

## 1. 五条硬规则

| # | 规则 | 说明 |
| --- | --- | --- |
| 1 | **只描边，不厚涂** | `fill: none` 或极低透明度（≤4%）。没有渐变填充、没有贴图、没有位图素材。 |
| 2 | **一条线宽** | 32×32 画布上 `strokeWidth = 1.6`（角色 1.7）。不要用粗细表达层级，用颜色和尺寸。 |
| 3 | **圆头圆角** | `strokeLinecap="round"`、`strokeLinejoin="round"`；转角用弧线（`quadraticCurveTo`）而不是尖角。 |
| 4 | **颜色只来自令牌** | 业务代码里不允许出现 `#rrggbb`，一律 `var(--token)`；Canvas 场景用 `draw.ts` 的调色板对象。 |
| 5 | **明暗双主题** | 每个颜色都必须同时定义 light / dark 两套，且两套都要保证可读（图标、文字、禁用态）。 |

## 2. 令牌

唯一来源：`src/ui/styles/tokens.css`。

- 背景：`--bg`、`--panel`、`--panel-2`、`--panel-3`、`--line`、`--line-soft`
- 文字：`--text`、`--muted`、`--primary-fg`
- 语义：`--p1`（己方/成功）、`--p2`（敌方/警告）、`--danger`、`--accent`
- 资源：`--wood`、`--stone`、`--iron`、`--gold`、`--diamond`
- 控件：`--btn-bg`、`--btn-hover`、`--cell-bg`、`--primary-bg-1/2`、`--tag-bg`
- 字体：`--font-sans`（正文）、`--font-mono`（数字/代码）
- 圆角：`--radius-sm/md/lg/pill`
- 描边：`--stroke-hair/base/bold`（1.4 / 1.6 / 1.8，供 Canvas 或内联样式引用）

派生色一律用 `color-mix(in srgb, var(--x) 20%, transparent)`，不要新造一个近似色。

## 3. 图标

- 全部从 `src/ui/icons.tsx` 导出，**组件里禁止内联 `<svg>`**（CI 会拦）。
- 统一 `viewBox="0 0 32 32"`，图形留 1~2px 内边距，避免贴边。
- 结构统一走 `<Glyph>` 底座（描边、圆角、无填充、`aria-hidden`）。
- 颜色靠 `currentColor` 继承，由外层 CSS 决定（`.cat-tool`、`.glyph-wood` 之类）。
- 新图标命名：`XxxGlyph`（角色/地块）、`ItemGlyph` 内部按 `ItemId` 分支。

## 4. 场景（Canvas）

决斗场景在 `src/ui/duel/draw.ts`，是这套风格里唯一"不能只靠 CSS"的部分，规则：

1. **分层绘制**：天空渐变（只允许同色相微渐变）→ 远山/云（细线）→ 地面 → 台面 → 角色 → 特效。
2. **两套调色板**：`PALETTES.light` / `PALETTES.dark`，字段命名一致（`skyTop`、`ground`、`p1`…），由 `theme` 参数选择。
3. **线宽 1.5~3**：轮廓 2.6、装饰 1、特效 3；不用阴影模糊，用 `shadowBlur` 会让画面变"糊"。
4. **动效靠位移与透明度**：抖屏、顿帧、残影、飘字，不做粒子贴图。

新游戏要做新场景时，复制 `Palette` 接口和分层函数，而不是重新发明一套画风。

## 5. 关键帧与手感

- 过渡 0.12~0.2s，缓动默认 `ease`；只有"按下去"用 0.08s + `translateY(1px)`。
- 循环动画只有一条：`pulse`（透明度 0.7↔1，1.6s）。
- 尊重 `prefers-reduced-motion`（全局已处理）。

## 6. 在新游戏里复用（三种递进方案）

### 方案 A：复制最小集（最快，适合一次性的小项目）

新项目里放这 4 个文件即可：

```
styles/tokens.css      颜色/字体/圆角
styles/base.css        按钮/面板/标签这些原子样式（从本仓库 global.css 抽）
icons.tsx              线条画图标库
scripts/style-guard.mjs 守卫脚本
```

再加一条 npm script：`"lint:style": "node scripts/style-guard.mjs"`。

### 方案 B：模板仓库（推荐，适合持续做多款）

把本仓库复制成 GitHub **Template repository**（或另建 `game-template`），删除游戏逻辑，保留：

```
src/ui/styles/{tokens,global}.css
src/ui/icons.tsx
src/gallery/*            ← 美术规范页
scripts/style-guard.mjs
.github/workflows/{ci,deploy-pages}.yml
```

新游戏用 "Use this template" 一键生成，天然继承风格、CI 和 Pages 部署。

### 方案 C：抽成内部包（≥2 款游戏稳定共用后）

拆一个 workspace 包，例如：

```
packages/art-kit/
  tokens.css
  base.css
  icons.tsx
  index.ts        // 导出 Glyph/ItemGlyph/... 与主题工具
```

游戏侧 `import { ItemGlyph } from '@dove/art-kit'`。用 `pnpm workspace` 或 npm workspaces 即可，不必发到 npm（可以 `file:` 引用）。

> 判断标准：**同一份 tokens/icons 被第二个项目复制时，就该考虑方案 C 了。**

## 7. 守卫：让规则自动生效

| 手段 | 命令 / 位置 | 拦住什么 |
| --- | --- | --- |
| 令牌检查 | `npm run lint:style` | 裸色值、组件内联 `<svg>`、字体不走 `--font-*` |
| 画廊 | `/gallery.html`（线上同地址） | 人眼对照：色板、全部图标、控件、排版、规则 |
| 单元测试 | `npm test` | 玩法逻辑，不涉及视觉 |
| CI | `.github/workflows/ci.yml` | 上面三条全部跑一遍 |

`style-guard.mjs` 的豁免清单很小，只放"确实是例外"的文件：

- 裸色值：`tokens.css`（令牌本体）、`duel/draw.ts`（Canvas 调色板）
- 内联 SVG：`icons.tsx`（图标库本体）、`Tutorial.tsx` / `TopBar.tsx`（一次性小图形）

要加新豁免，等于在说"这个决定要脱离设计系统"——请在 PR 里说明原因。

## 8. 新游戏上手清单

- [ ] 复制 `tokens.css`，确认 light/dark 两套都能看
- [ ] 页面骨架只用 `--panel` / `--line` / `--radius-*` / `--shadow-soft`
- [ ] 所有图标进 `icons.tsx`，统一 32×32 与 1.6 描边
- [ ] 有 Canvas 场景的话，复制 `Palette` 接口并写两套调色板
- [ ] 加 `/gallery` 页（哪怕只有色板 + 图标两层）
- [ ] 加 `lint:style` 并在 CI 里跑
- [ ] 截图对比：新游戏和旧游戏的按钮、面板、图标并排看，不应该有"两种语言"

## 9. 常见漂移与修法

| 症状 | 原因 | 修法 |
| --- | --- | --- |
| 新页面"看着更现代" | 引入了新圆角/阴影/字体 | 回到 `--radius-*`、`--shadow-soft`、`--font-*` |
| 图标有的粗有的细 | 图标不是同一个底座画的 | 全部走 `<Glyph>`，固定 1.6 |
| 深色模式下看不清 | 只定义了浅色 | 每个新色必须同时写 dark 分支 |
| 场景像"另一个游戏" | Canvas 自己造了色 | 复用 `Palette` 接口，只换字段值 |
| 面板颜色越来越杂 | 用了 `color-mix` 之外的近似色 | 统一 `color-mix(var(--x) n%, transparent)` |

---

配套：在线画廊 `/gallery.html`、令牌 `src/ui/styles/tokens.css`、图标 `src/ui/icons.tsx`、守卫 `scripts/style-guard.mjs`。
