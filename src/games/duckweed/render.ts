/**
 * 浮萍棋的 Canvas 绘制层。
 * 按 ART_STYLE §4：两套调色板、分层绘制、线宽 1.5–3、不用模糊阴影。
 */
import { centerOf, edgeKeyOf, edgeMid, edgeSegment } from './core/board';
import type { Cell, GameState, Partition, Vec } from './core/types';
import { SPREAD_RAD } from './core/types';

export interface Palette {
  boardFill: string;
  boardEdge: string;
  grid: string;
  centerFill: string;
  centerLine: string;
  p1: string;
  p2: string;
  duck1Fill: string;
  duck2Fill: string;
  rock: string;
  rockFill: string;
  aim: string;
  aimFill: string;
  hit: string;
  highlight: string;
  edgeHi: string;
  homeFill: string;
}

export const PALETTES: Record<'light' | 'dark', Palette> = {
  light: {
    boardFill: '#ffffff',
    boardEdge: '#ded4c4',
    grid: '#ece4d7',
    centerFill: 'rgba(14, 143, 92, 0.05)',
    centerLine: 'rgba(14, 143, 92, 0.38)',
    p1: '#0e8f5c',
    p2: '#b06a00',
    duck1Fill: 'rgba(14, 143, 92, 0.14)',
    duck2Fill: 'rgba(176, 106, 0, 0.14)',
    rock: '#5c6a78',
    rockFill: 'rgba(92, 106, 120, 0.14)',
    aim: 'rgba(37, 99, 235, 0.55)',
    aimFill: 'rgba(37, 99, 235, 0.05)',
    hit: '#c23b2c',
    highlight: 'rgba(37, 99, 235, 0.85)',
    edgeHi: 'rgba(37, 99, 235, 0.45)',
    homeFill: 'rgba(14, 143, 92, 0.045)',
  },
  dark: {
    boardFill: '#121a23',
    boardEdge: '#24303c',
    grid: '#1a232d',
    centerFill: 'rgba(61, 220, 151, 0.06)',
    centerLine: 'rgba(61, 220, 151, 0.36)',
    p1: '#3ddc97',
    p2: '#ffb454',
    duck1Fill: 'rgba(61, 220, 151, 0.16)',
    duck2Fill: 'rgba(255, 180, 84, 0.16)',
    rock: '#9aa7b4',
    rockFill: 'rgba(154, 167, 180, 0.14)',
    aim: 'rgba(110, 168, 255, 0.6)',
    aimFill: 'rgba(110, 168, 255, 0.07)',
    hit: '#ff6b6b',
    highlight: 'rgba(110, 168, 255, 0.9)',
    edgeHi: 'rgba(110, 168, 255, 0.5)',
    homeFill: 'rgba(61, 220, 151, 0.05)',
  },
};

export interface Layout {
  size: number;
  cell: number;
  board: number;
  ox: number;
  oy: number;
}

export function createLayout(width: number, height: number, size: number): Layout {
  const pad = 10;
  const cell = Math.max(8, Math.floor(Math.min(width - pad * 2, height - pad * 2) / size));
  const board = cell * size;
  return {
    size,
    cell,
    board,
    ox: Math.floor((width - board) / 2),
    oy: Math.floor((height - board) / 2),
  };
}

export function cellAt(layout: Layout, px: number, py: number): Cell | null {
  const x = Math.floor((px - layout.ox) / layout.cell);
  const y = Math.floor((py - layout.oy) / layout.cell);
  if (x < 0 || y < 0 || x >= layout.size || y >= layout.size) return null;
  return { x, y };
}

export function pointToBoard(layout: Layout, px: number, py: number): Vec {
  return { x: (px - layout.ox) / layout.cell, y: (py - layout.oy) / layout.cell };
}

/** 点击落在哪条候选边上（取最近的边中点）。 */
export function edgeAt(layout: Layout, px: number, py: number, keys: string[]): string | null {
  const p = pointToBoard(layout, px, py);
  let best: string | null = null;
  let bestDist = 0.55;
  for (const key of keys) {
    const mid = edgeMid(key);
    const d = Math.hypot(mid.x - p.x, mid.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = key;
    }
  }
  return best;
}

export interface ShotFx {
  points: Vec[];
  hit: boolean;
  alpha: number;
}

export interface UiView {
  theme: 'light' | 'dark';
  aim: number | null;
  highlightCells: Cell[];
  highlightEdges: string[];
  selectedWallId: number | null;
  shot: ShotFx | null;
  /** 开局布置阶段：高亮自己的半场 */
  setupRows: { from: number; to: number } | null;
  turnOwner: 0 | 1;
}

function px(layout: Layout, x: number): number {
  return layout.ox + x * layout.cell;
}

function py(layout: Layout, y: number): number {
  return layout.oy + y * layout.cell;
}

function strokeEdge(ctx: CanvasRenderingContext2D, layout: Layout, key: string) {
  const [a, b] = edgeSegment(key);
  ctx.beginPath();
  ctx.moveTo(px(layout, a.x), py(layout, a.y));
  ctx.lineTo(px(layout, b.x), py(layout, b.y));
}

function drawCellHighlight(ctx: CanvasRenderingContext2D, layout: Layout, cell: Cell, color: string) {
  const pad = 3;
  const x = px(layout, cell.x) + pad;
  const y = py(layout, cell.y) + pad;
  const s = layout.cell - pad * 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.roundRect(x, y, s, s, 6);
  ctx.stroke();
  ctx.restore();
}

function drawRock(ctx: CanvasRenderingContext2D, layout: Layout, cell: Cell, palette: Palette) {
  const c = centerOf(cell);
  const cx = px(layout, c.x);
  const cy = py(layout, c.y);
  const r = layout.cell * 0.26;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r * 0.5);
  ctx.quadraticCurveTo(cx - r * 1.1, cy - r * 0.4, cx - r * 0.2, cy - r * 0.9);
  ctx.quadraticCurveTo(cx + r * 0.8, cy - r * 1.1, cx + r, cy - r * 0.1);
  ctx.quadraticCurveTo(cx + r * 1.1, cy + r * 0.7, cx + r * 0.2, cy + r * 0.95);
  ctx.quadraticCurveTo(cx - r * 0.7, cy + r * 1, cx - r, cy + r * 0.5);
  ctx.closePath();
  ctx.fillStyle = palette.rockFill;
  ctx.fill();
  ctx.strokeStyle = palette.rock;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawDuckweed(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  cell: Cell,
  owner: 0 | 1,
  palette: Palette,
) {
  const c = centerOf(cell);
  const cx = px(layout, c.x);
  const cy = py(layout, c.y);
  const r = layout.cell * 0.24;
  const color = owner === 0 ? palette.p1 : palette.p2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = owner === 0 ? palette.duck1Fill : palette.duck2Fill;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 缺口 + 叶脉：让「浮萍」和石头一眼能分开
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.42, cy - r * 0.9);
  ctx.lineTo(cx, cy - r * 0.12);
  ctx.lineTo(cx + r * 0.42, cy - r * 0.9);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.1);
  ctx.lineTo(cx, cy + r * 0.85);
  ctx.moveTo(cx - r * 0.55, cy + r * 0.45);
  ctx.lineTo(cx + r * 0.55, cy + r * 0.45);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawPartition(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  partition: Partition,
  palette: Palette,
  highlighted: boolean,
) {
  const key = edgeKeyOf(partition.x, partition.y, partition.side, layout.size);
  if (!key) return;
  const color = partition.owner === 0 ? palette.p1 : palette.p2;

  ctx.save();
  ctx.lineCap = 'round';
  strokeEdge(ctx, layout, key);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.6, layout.cell * 0.1);
  ctx.stroke();

  if (highlighted) {
    strokeEdge(ctx, layout, key);
    ctx.strokeStyle = palette.highlight;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(6, layout.cell * 0.18);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const mid = edgeMid(key);
  ctx.beginPath();
  ctx.arc(px(layout, mid.x), py(layout, mid.y), Math.max(2, layout.cell * 0.055), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  cell: Cell,
  owner: 0 | 1,
  hp: number,
  maxHp: number,
  palette: Palette,
) {
  const c = centerOf(cell);
  const cx = px(layout, c.x);
  const cy = py(layout, c.y);
  const r = layout.cell * 0.3;
  const color = owner === 0 ? palette.p1 : palette.p2;

  ctx.save();
  // 身体
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.15, cy + r * 0.15, r * 0.95, r * 0.62, -0.28, 0, Math.PI * 2);
  ctx.fillStyle = owner === 0 ? palette.duck1Fill : palette.duck2Fill;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 头
  ctx.beginPath();
  ctx.arc(cx + r * 0.62, cy - r * 0.5, r * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = palette.boardFill;
  ctx.fill();
  ctx.stroke();

  // 喙
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.95, cy - r * 0.58);
  ctx.lineTo(cx + r * 1.35, cy - r * 0.46);
  ctx.lineTo(cx + r * 0.95, cy - r * 0.32);
  ctx.stroke();

  // 血条
  const pipR = Math.max(1.6, layout.cell * 0.045);
  const gap = pipR * 2.6;
  const startX = cx - ((maxHp - 1) * gap) / 2;
  const pipY = py(layout, cell.y) + layout.cell * 0.87;
  for (let i = 0; i < maxHp; i += 1) {
    ctx.beginPath();
    ctx.arc(startX + i * gap, pipY, pipR, 0, Math.PI * 2);
    if (i < hp) {
      ctx.fillStyle = palette.hit;
      ctx.fill();
    } else {
      ctx.strokeStyle = palette.rock;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawShot(ctx: CanvasRenderingContext2D, layout: Layout, shot: ShotFx, palette: Palette) {
  if (shot.points.length < 2) return;
  ctx.save();
  ctx.globalAlpha = shot.alpha;
  ctx.beginPath();
  ctx.moveTo(px(layout, shot.points[0].x), py(layout, shot.points[0].y));
  for (let i = 1; i < shot.points.length; i += 1) {
    ctx.lineTo(px(layout, shot.points[i].x), py(layout, shot.points[i].y));
  }
  ctx.strokeStyle = shot.hit ? palette.hit : palette.aim;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const last = shot.points[shot.points.length - 1];
  const lx = px(layout, last.x);
  const ly = py(layout, last.y);
  if (shot.hit) {
    const r = layout.cell * 0.22;
    ctx.beginPath();
    ctx.moveTo(lx - r, ly - r);
    ctx.lineTo(lx + r, ly + r);
    ctx.moveTo(lx + r, ly - r);
    ctx.lineTo(lx - r, ly + r);
    ctx.strokeStyle = palette.hit;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  state: GameState,
  view: UiView,
): void {
  const palette = PALETTES[view.theme];
  ctx.save();
  ctx.clearRect(0, 0, layout.board + layout.ox * 2, layout.board + layout.oy * 2);

  // 棋盘底
  ctx.fillStyle = palette.boardFill;
  ctx.strokeStyle = palette.boardEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(layout.ox, layout.oy, layout.board, layout.board, 10);
  ctx.fill();
  ctx.stroke();

  // 自己的半场（布置阶段）
  if (view.setupRows) {
    const y0 = py(layout, view.setupRows.from);
    const y1 = py(layout, view.setupRows.to + 1);
    ctx.fillStyle = palette.homeFill;
    ctx.fillRect(layout.ox, y0, layout.board, y1 - y0);
  }

  // 中央 3×3
  {
    const from = Math.floor((state.size - 3) / 2);
    const x0 = px(layout, from);
    const y0 = py(layout, from);
    const s = layout.cell * 3;
    ctx.fillStyle = palette.centerFill;
    ctx.fillRect(x0, y0, s, s);
    ctx.strokeStyle = palette.centerLine;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, s - 1, s - 1);
    ctx.setLineDash([]);
  }

  // 网格
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  for (let i = 1; i < state.size; i += 1) {
    ctx.beginPath();
    ctx.moveTo(px(layout, i), layout.oy);
    ctx.lineTo(px(layout, i), layout.oy + layout.board);
    ctx.moveTo(layout.ox, py(layout, i));
    ctx.lineTo(layout.ox + layout.board, py(layout, i));
    ctx.stroke();
  }

  // 高亮格
  for (const cell of view.highlightCells) drawCellHighlight(ctx, layout, cell, palette.highlight);

  // 障碍
  for (const rock of state.rocks) drawRock(ctx, layout, rock, palette);

  // 浮萍
  for (const weed of state.duckweeds) drawDuckweed(ctx, layout, weed, weed.owner, palette);

  // 隔板
  for (const part of state.partitions) {
    drawPartition(ctx, layout, part, palette, part.id === view.selectedWallId);
  }

  // 高亮边（可放 / 可转向）
  for (const key of view.highlightEdges) {
    const taken = state.partitions.some((p) => {
      const own = edgeKeyOf(p.x, p.y, p.side, state.size);
      return own === key;
    });

    if (!taken) {
      strokeEdge(ctx, layout, key);
      ctx.strokeStyle = palette.edgeHi;
      ctx.lineWidth = Math.max(3, layout.cell * 0.14);
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    const mid = edgeMid(key);
    const dotR = Math.max(2.6, layout.cell * 0.075);
    ctx.beginPath();
    ctx.arc(px(layout, mid.x), py(layout, mid.y), dotR, 0, Math.PI * 2);
    ctx.fillStyle = palette.highlight;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px(layout, mid.x), py(layout, mid.y), dotR + 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = palette.boardFill;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // 玩家
  for (const player of state.players) {
    drawPlayer(ctx, layout, player.pos, player.index, player.hp, 4, palette);
  }

  // 瞄准锥与弹道都裁在棋盘内
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(layout.ox, layout.oy, layout.board, layout.board, 10);
  ctx.clip();

  // 瞄准锥
  if (view.aim !== null) {
    const shooter = state.players[view.turnOwner];
    const c = centerOf(shooter.pos);
    const cx = px(layout, c.x);
    const cy = py(layout, c.y);
    const len = layout.board * 1.6;
    const half = SPREAD_RAD;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(view.aim - half) * len, cy + Math.sin(view.aim - half) * len);
    ctx.lineTo(cx + Math.cos(view.aim + half) * len, cy + Math.sin(view.aim + half) * len);
    ctx.closePath();
    ctx.fillStyle = palette.aimFill;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(view.aim) * len, cy + Math.sin(view.aim) * len);
    ctx.strokeStyle = palette.aim;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 弹道
  if (view.shot) drawShot(ctx, layout, view.shot, palette);

  ctx.restore();
  ctx.restore();
}
