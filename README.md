# 斑鸠游戏集合 · Dove Games

[![Deploy to GitHub Pages](https://github.com/mosaLacr1/dove-games/actions/workflows/deploy.yml/badge.svg)](https://github.com/mosaLacr1/dove-games/actions/workflows/deploy.yml)

一个可以不断往里塞新游戏的小游戏合集：**先进大厅选游戏，再进入游玩**。
外壳（大厅 / 选卡 / 主题 / 返回 / 规则弹窗 / 存档命名空间 / 出错兜底）是公共的，
每款游戏只是一个目录，自己带逻辑、界面和样式。

美术沿用 `art-kit`（来自 `dove_war@0feb2e7`）的线条画规范：只描边不厚涂、统一线宽、颜色只用令牌、
明暗双主题。详见 [docs/ART_STYLE.md](docs/ART_STYLE.md)。

```
大厅（#/）  ──点卡片──▶  游戏（#/g/<id>）  ──「大厅」按钮 / 改 hash──▶  大厅
```

## 现在有什么

| 游戏 | 说明 | 状态 |
| --- | --- | --- |
| 溢出！ `overflow` | 7×7 推挤：把别人的方块挤出棋盘，2–4 人（座位可真人/电脑） | 可玩 |
| 最后一张牌！ `last-card` | 108 张四色牌：同色 / 同数字 / 同功能接牌，先出完手牌的人赢（受 UNO 的启发） | 可玩 |
| 浮萍棋 `duckweed` | 13×13 棋盘：铺浮萍当跳板、立隔板挡箭、弓箭散布 ±6°，单人打 AI | 可玩 |
| 一页任务 `opq` | 骰子 roguelike：5 颗骰子凑骰型、力量×精准算战力，打穿三幕 12 场（斑鸠版） | 可玩 |
| 斑鸠翻牌 `memory` | 翻牌配对，3 档难度，本地记录最佳用时 | 可玩（示例级） |
| 模块自检 `_template` | 验证 api / 存档 / 提示条，也是新游戏的复制模板 | 隐藏，`#/g/_template` 可见 |

> `_template` 在 `meta.tsx` 里标了 `hidden: true`，所以不进大厅，只能直接输地址打开。

规则口径见 docs/rules/：
[一页任务](docs/plans/opq-dove-plan.md)（原作规则译文 + 斑鸠化改写 + 数值校准说明）；
[溢出！](docs/rules/overflow-review.md)（无法推动方块锁整行整列、不算色块、不能做上一步的逆向操作）；
[浮萍棋](docs/rules/duckweed-review.md)（浮萍 ≤3 格放置、隔板可拆且场上上限 8、隔板同格任意换边、万向射击无射程上限、散布 ±6°、
**每回合最多射一箭**、中央 3×3 铺满即胜）；
[最后一张牌！](docs/rules/last-card-review.md)（108 张构成、+4 无质疑、叠加开关默认关、3 秒喊牌与「抓」、131 分算例）。

## 快速开始

```bash
npm install          # 若环境拦截 npm 生命周期脚本：npm install --ignore-scripts
npm run dev          # http://127.0.0.1:5173
npm run check        # 类型检查 + 单测 + 美术守卫 + 生产构建
```

Node 需要 ≥ 18（本机验证在 Node 20.10 / Vite 6 / React 18）。

## 目录结构

```
src/
  main.tsx              入口：样式加载顺序 + 主题首帧 + createRoot
  App.tsx               hash 路由：大厅 / 游戏 / 找不到
  kit/                  美术层（唯一允许出现 <svg> 的地方）
    icons.tsx           线条画图标库：地块 / 物品 / 斑鸠 / 界面符号
    index.ts            统一出口
  styles/
    tokens.css          设计令牌（颜色 / 字体 / 圆角 / 描边），light + dark
    base.css            .btn / .panel / .badge / .toast 等原子样式
    kit.css             图标尺寸与语义色类
    shell.css           顶栏 / 大厅 / 游戏框架 / 规则弹窗
  shell/
    Lobby.tsx           大厅：卡片网格、继续上次、主题开关
    GameView.tsx        游戏框架：返回、标题、规则弹窗、Suspense
    GameErrorBoundary.tsx  单个游戏崩溃不影响外壳
    router.ts           #/g/<id> 解析，navigate / goLobby / goGame
    storage.ts          按游戏隔离的 localStorage + 最近游玩
    theme.tsx           light/dark，跟随系统，记住选择
    toasts.tsx          全局提示条（toast(...) / <Toaster/>）
  games/
    types.ts            GameMeta / GameProps / GameApi 契约
    registry.ts         import.meta.glob 自动装配，无需手写注册
    _template/          复制这一份开始（隐藏）
    memory/             翻牌：meta.tsx + Game.tsx + core.ts + 测试
    duckweed/           浮萍棋：core/{types,board,rules,ai} + render.ts + Game.tsx + 测试
    overflow/           溢出！：core/{types,rules,ai} + Game.tsx + 测试（DOM 棋盘，无 Canvas）
    last-card/          最后一张牌！：core/{types,deck,rules,ai} + Game.tsx + 测试
  lib/
    rng.ts              可复现随机（种子），射击与开局布置用
docs/
  ART_STYLE.md          美术规范（来自 art-kit）
  ADDING_A_GAME.md      新增游戏的完整说明书
  rules/
    duckweed-review.md  浮萍棋规则审阅 + 确认结果
scripts/
  style-guard.mjs       美术守卫：裸色值 / 内联 svg / 非令牌字体
```

## 外壳给游戏什么

游戏组件收到一个 `api`，不需要自己碰路由、存储和全局状态：

```ts
interface GameApi {
  id: string;                            // = 目录名
  exit(): void;                          // 回大厅
  openRules(): void;                     // 打开本游戏的规则弹窗
  toast(message: string, kind?): void;   // 底部提示条
  storage: { load, save, remove, clear }; // 只属于本游戏的命名空间
  theme: 'light' | 'dark';               // Canvas / 调色板用
}
```

## 新增一款游戏

```bash
cp -r src/games/_template src/games/your-game
```

1. 改 `meta.tsx`：标题、一句话简介、人数、时长、标签、卡片插画（`src/kit` 里的图标）、色调；
2. 改 `Game.tsx`：玩法界面，纯规则拆到同目录 `core.ts` 并写 `core.test.ts`；
3. 样式放同目录 `xxx.css`，由 `Game.tsx` import（只引用 `var(--token)`）；
4. 大厅自动出现卡片——`registry.ts` 用 `import.meta.glob` 收集，**不用改任何注册表**。

规则文档里还写了命名空间、测试、隐藏模块、Canvas 调色板等约定：[docs/ADDING_A_GAME.md](docs/ADDING_A_GAME.md)。

## 约定（会被检查的部分）

| 检查 | 命令 | 拦什么 |
| --- | --- | --- |
| 类型 | `npm run typecheck` | 契约用错、meta 缺字段 |
| 单测 | `npm test` | 游戏规则被改坏 |
| 美术守卫 | `npm run lint:style` | 裸色值、组件内联 `<svg>`、非令牌字体 |

`style-guard.mjs` 的白名单只有两个文件：`tokens.css`（令牌本体）和 `kit/icons.tsx`（图标库本体）。
要加豁免，等于在说「这个决定要脱离设计系统」，应写清理由。

## 部署

线上地址：**https://mosaLacr1.github.io/dove-games/**

推送到 `main` 即自动部署到 GitHub Pages，工作流见 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：
CI 里 `npm ci` → `npm run check`（类型 + 单测 + 美术守卫 + 构建），通过后把 `dist/` 上传并发布。
任何一步失败都不会覆盖线上版本。

首次需要在仓库 **Settings → Pages → Source** 里选 **GitHub Actions**（只需点一次）。

本地验证生产包：

```bash
npm run build && npm run preview
```

`vite.config.ts` 的 `base: './'` 让 `dist/` 能放在任意子路径；路由走 hash（`#/g/<id>`），
所以不需要 404 回退或 SPA 重写规则。没有后端、没有联网、没有账号；存档只在浏览器 localStorage 里。
