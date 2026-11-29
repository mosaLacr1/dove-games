import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import type { GameProps } from '../types';
import { BowGlyph, DuckweedGlyph, HeartGlyph, RockGlyph, WallGlyph } from '../../kit';
import { mulberry32, randomSeed } from '../../lib/rng';
import {
  allCells,
  centerCount,
  centerOf,
  dist,
  edgeKeyOf,
  partitionKey,
  partitionOnEdge,
} from './core/board';
import {
  SIDES,
  applyAction,
  canJump,
  canPlaceDuckweed,
  canPlaceSetupRock,
  canRemoveDuckweed,
  canRemoveWall,
  createInitialState,
  finishSetup,
  legalWallKeys,
  placeSetupRock,
  rocksOf,
  wallCountOf,
} from './core/rules';
import { chooseAiAction } from './core/ai';
import type { Action, Cell, GameState, Side } from './core/types';
import { AP_PER_TURN, REACH, ROCKS_PER_PLAYER, WALLS_ON_BOARD_MAX } from './core/types';
import { cellAt, createLayout, drawBoard, edgeAt, pointToBoard } from './render';
import type { ShotFx, UiView } from './render';
import './duckweed.css';

type Mode = 'idle' | 'duckweed' | 'removeDuckweed' | 'jump' | 'shoot' | 'wall' | 'removeWall' | 'rotateWall';

interface BattleRecord {
  wins: number;
  losses: number;
}

function ActionButton(props: {
  active?: boolean;
  disabled?: boolean;
  onClick(): void;
  icon: ReactElement;
  label: string;
  cost?: string;
}) {
  return (
    <button
      type="button"
      className={`dw-action ${props.active ? 'is-active' : ''}`}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <span className="dw-action-icon">{props.icon}</span>
      <span className="dw-action-label">{props.label}</span>
      {props.cost ? <span className="dw-action-cost">{props.cost}</span> : null}
    </button>
  );
}

function HpRow({ hp, name }: { hp: number; name: string }) {
  return (
    <span className="dw-hp" aria-label={`${name} 生命 ${hp}`}>
      {[0, 1, 2, 3].map((i) => (
        <HeartGlyph key={i} className={`dw-heart ${i < hp ? 'is-full' : 'is-empty'}`} />
      ))}
    </span>
  );
}

export default function DuckweedGame({ api }: GameProps) {
  const [state, setState] = useState<GameState>(createInitialState);
  const [mode, setMode] = useState<Mode>('idle');
  const [aim, setAim] = useState<number | null>(null);
  const [selectedWallId, setSelectedWallId] = useState<number | null>(null);
  const [shotFx, setShotFx] = useState<ShotFx | null>(null);
  const [shotSeq, setShotSeq] = useState(0);
  const [box, setBox] = useState(560);
  const [hoverCell, setHoverCell] = useState<Cell | null>(null);
  const [record, setRecord] = useState<BattleRecord>(() =>
    api.storage.load<BattleRecord>('record', { wins: 0, losses: 0 }),
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rngRef = useRef(mulberry32(randomSeed()));
  const stateRef = useRef(state);
  stateRef.current = state;

  const human = state.players[0];
  const ai = state.players[1];
  const myTurn = state.phase === 'play' && state.current === 0 && state.ap > 0;

  const layout = useMemo(() => createLayout(box, box, state.size), [box, state.size]);

  const run = useCallback((action: Action): boolean => {
    const current = stateRef.current;
    const result = applyAction(current, action, rngRef.current);
    if (!result.ok) return false;
    stateRef.current = result.state;
    setState(result.state);
    if (result.shot) {
      setShotFx({ points: result.shot.points, hit: result.shot.hit, alpha: 1 });
      setShotSeq((n) => n + 1);
    }
    return true;
  }, []);

  /* ---------------------------- 画布尺寸 ---------------------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => setBox(canvas.clientWidth || 560));
    observer.observe(canvas);
    setBox(canvas.clientWidth || 560);
    return () => observer.disconnect();
  }, []);

  /* ---------------------------- 高亮 ---------------------------- */
  const highlightCells = useMemo<Cell[]>(() => {
    if (state.phase === 'setup') {
      return hoverCell && canPlaceSetupRock(state, hoverCell, 0) ? [hoverCell] : [];
    }
    if (!myTurn) return [];

    if (mode === 'rotateWall' && selectedWallId !== null) {
      const part = state.partitions.find((p) => p.id === selectedWallId);
      return part ? [{ x: part.x, y: part.y }] : [];
    }

    switch (mode) {
      case 'duckweed':
        return allCells(state.size).filter((cell) => canPlaceDuckweed(state, cell));
      case 'removeDuckweed':
        return state.duckweeds.filter((d) => canRemoveDuckweed(state, { x: d.x, y: d.y })).map((d) => ({ x: d.x, y: d.y }));
      case 'jump':
        return state.duckweeds.filter((d) => canJump(state, { x: d.x, y: d.y })).map((d) => ({ x: d.x, y: d.y }));
      default:
        return [];
    }
  }, [state, mode, myTurn, hoverCell]);

  const highlightEdges = useMemo<string[]>(() => {
    if (state.phase !== 'play' || !myTurn) return [];
    if (mode === 'wall') return legalWallKeys(state);

    if (mode === 'removeWall') {
      return state.partitions
        .filter((p) => dist(human.pos, p) <= REACH)
        .map((p) => partitionKey(p, state.size))
        .filter(Boolean);
    }

    if (mode === 'rotateWall') {
      if (selectedWallId === null) {
        return state.partitions
          .filter((p) => p.owner === 0 && dist(human.pos, p) <= REACH)
          .map((p) => partitionKey(p, state.size))
          .filter(Boolean);
      }
      const part = state.partitions.find((p) => p.id === selectedWallId);
      if (!part) return [];
      return SIDES.map((side) => edgeKeyOf(part.x, part.y, side, state.size))
        .filter((key): key is string => Boolean(key))
        .filter((key) => key !== partitionKey(part, state.size) && !partitionOnEdge(state, key));
    }

    return [];
  }, [state, mode, myTurn, selectedWallId, human.pos]);

  const view = useMemo<UiView>(
    () => ({
      theme: api.theme,
      aim: mode === 'shoot' && myTurn ? aim : null,
      highlightCells,
      highlightEdges,
      selectedWallId,
      shot: shotFx ? { ...shotFx, alpha: shotFx.alpha } : null,
      setupRows: state.phase === 'setup' ? { from: 0, to: 5 } : null,
      turnOwner: state.current,
    }),
    [api.theme, mode, myTurn, aim, highlightCells, highlightEdges, selectedWallId, shotFx, state.phase, state.current],
  );

  /* ---------------------------- 绘制 ---------------------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const size = Math.round(box);
    if (size <= 0) return;
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBoard(ctx, layout, state, view);
  }, [box, layout, state, view]);

  /* ---------------------------- 弹道淡出 ---------------------------- */
  useEffect(() => {
    if (shotSeq === 0) return;
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const t = (performance.now() - start) / 900;
      if (t >= 1) {
        setShotFx(null);
        return;
      }
      setShotFx((current) => (current ? { ...current, alpha: 1 - t } : current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shotSeq]);

  /* ---------------------------- 电脑回合 ---------------------------- */
  useEffect(() => {
    if (state.phase !== 'play' || state.current !== 1) return;
    const timer = window.setTimeout(() => {
      const current = stateRef.current;
      const action = chooseAiAction(current);
      if (action && run(action)) return;
      run({ type: 'endTurn' });
    }, 620);
    return () => window.clearTimeout(timer);
  }, [state, run]);

  /* ---------------------------- 结算记录 ---------------------------- */
  useEffect(() => {
    if (state.phase !== 'over' || state.winner === null) return;
    setRecord((prev) => {
      const next = state.winner === 0
        ? { wins: prev.wins + 1, losses: prev.losses }
        : { wins: prev.wins, losses: prev.losses + 1 };
      api.storage.save('record', next);
      return next;
    });
  }, [state.phase, state.winner, api.storage]);

  /* ---------------------------- Esc 取消 ---------------------------- */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMode('idle');
      setAim(null);
      setSelectedWallId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ---------------------------- 输入 ---------------------------- */
  const localPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const p = localPoint(event);
    const cell = cellAt(layout, p.x, p.y);
    setHoverCell(cell);
    if (mode !== 'shoot' || !myTurn) return;
    const origin = centerOf(human.pos);
    const boardPoint = pointToBoard(layout, p.x, p.y);
    setAim(Math.atan2(boardPoint.y - origin.y, boardPoint.x - origin.x));
  };

  const handleSetupClick = (cell: Cell | null) => {
    if (!cell) return;
    const placed = placeSetupRock(stateRef.current, cell, 0);
    if (!placed) {
      api.toast('只能放在自己半场，且要避开起始格与中央 3×3', 'warn');
      return;
    }
    if (rocksOf(placed, 0) >= ROCKS_PER_PLAYER) {
      const started = finishSetup(placed, rngRef.current);
      stateRef.current = started;
      setState(started);
      api.toast('开局，你先行动', 'success');
    } else {
      stateRef.current = placed;
      setState(placed);
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (state.phase === 'over') return;
    const p = localPoint(event);
    const cell = cellAt(layout, p.x, p.y);

    if (state.phase === 'setup') {
      handleSetupClick(cell);
      return;
    }
    if (!myTurn) {
      api.toast('等电脑走完', 'warn');
      return;
    }

    if (mode === 'shoot') {
      const origin = centerOf(human.pos);
      const boardPoint = pointToBoard(layout, p.x, p.y);
      const angle = Math.atan2(boardPoint.y - origin.y, boardPoint.x - origin.x);
      if (run({ type: 'shoot', angle })) setMode('idle');
      else api.toast('每回合只能射一箭', 'warn');
      return;
    }

    if (mode === 'duckweed' && cell) {
      if (!run({ type: 'placeDuckweed', cell })) api.toast('这里放不了浮萍', 'warn');
      return;
    }
    if (mode === 'removeDuckweed' && cell) {
      if (!run({ type: 'removeDuckweed', cell })) api.toast('这里拆不了浮萍', 'warn');
      return;
    }
    if (mode === 'jump' && cell) {
      if (!run({ type: 'jump', cell })) api.toast('跳不到那里', 'warn');
      return;
    }

    const edge = edgeAt(layout, p.x, p.y, highlightEdges);
    if (mode === 'wall') {
      if (!edge) return api.toast('点边上的圆点放隔板', 'warn');
      if (!run({ type: 'placeWall', key: edge })) api.toast('这里放不了隔板', 'warn');
      return;
    }
    if (mode === 'removeWall') {
      if (!edge) return;
      const part = partitionOnEdge(state, edge);
      if (!part) return;
      if (!run({ type: 'removeWall', id: part.id })) api.toast('够不到这块隔板', 'warn');
      return;
    }
    if (mode === 'rotateWall') {
      if (selectedWallId === null) {
        if (!edge) return;
        const part = partitionOnEdge(state, edge);
        if (part && part.owner === 0) setSelectedWallId(part.id);
        return;
      }
      const part = state.partitions.find((p) => p.id === selectedWallId);
      if (!part) {
        setSelectedWallId(null);
        return;
      }
      if (!edge) {
        setSelectedWallId(null);
        return;
      }
      const side = SIDES.find((s) => edgeKeyOf(part.x, part.y, s, state.size) === edge) as Side | undefined;
      if (!side) return;
      if (!run({ type: 'rotateWall', id: part.id, side })) api.toast('这块板转不过去', 'warn');
      setSelectedWallId(null);
    }
  };

  const toggleMode = (next: Mode) => {
    setMode((current) => (current === next ? 'idle' : next));
    setAim(null);
    setSelectedWallId(null);
  };

  const restart = () => {
    rngRef.current = mulberry32(randomSeed());
    const fresh = createInitialState();
    stateRef.current = fresh;
    setState(fresh);
    setMode('idle');
    setAim(null);
    setSelectedWallId(null);
    setShotFx(null);
  };

  const randomSetup = () => {
    let next = stateRef.current;
    let guard = 0;
    while (rocksOf(next, 0) < ROCKS_PER_PLAYER && guard < 400) {
      guard += 1;
      const cell = {
        x: Math.floor(rngRef.current() * next.size),
        y: Math.floor(rngRef.current() * 6),
      };
      const placed = placeSetupRock(next, cell, 0);
      if (placed) next = placed;
    }
    const started = finishSetup(next, rngRef.current);
    stateRef.current = started;
    setState(started);
  };

  const humanCenter = centerCount(state, 0);
  const aiCenter = centerCount(state, 1);
  const humanWalls = wallCountOf(state, 0);
  const canAct = myTurn;
  const draft = state.phase === 'setup';

  return (
    <div className="duckweed">
      <div className="dw-stage">
        <canvas
          ref={canvasRef}
          className={`dw-canvas ${mode === 'shoot' ? 'is-aiming' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => {
            setAim(null);
            setHoverCell(null);
          }}
        />

        {draft ? (
          <div className="dw-banner">
            <strong>开局布置</strong>
            <span>
              在自己半场放 5 块障碍（{rocksOf(state, 0)}/{ROCKS_PER_PLAYER}），避开起始格与中央 3×3
            </span>
            <button type="button" className="btn btn-small" onClick={randomSetup}>
              随机摆完
            </button>
          </div>
        ) : null}

        {state.phase === 'over' ? (
          <div className="dw-overlay">
            <div className="panel dw-result">
              <h2>
                {state.winner === null
                  ? '时间到，平局'
                  : state.winner === 0
                    ? '你赢了'
                    : '电脑赢了'}
              </h2>
              <p className="muted">
                {state.winReason === 'kill'
                  ? '对手被射杀。'
                  : state.winReason === 'center'
                    ? '中央 9 格被同一方浮萍铺满。'
                    : '回合数用尽，按血量 / 命中 / 资源判定。'}
              </p>
              <p className="dw-score">
                战绩：{record.wins} 胜 {record.losses} 负 · 共用 {state.turn} 个回合
              </p>
              <div className="dw-result-actions">
                <button type="button" className="btn btn-primary" onClick={restart}>
                  再来一局
                </button>
                <button type="button" className="btn" onClick={() => api.exit()}>
                  回大厅
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <aside className="dw-panel">
        <div className={`dw-turn ${state.current === 0 ? 'is-me' : 'is-ai'}`}>
          <span className="dw-turn-name">{state.phase === 'setup' ? '布置阶段' : state.current === 0 ? '你的回合' : '电脑回合'}</span>
          {state.shotUsed ? <span className="dw-shot-flag">弓已用</span> : null}
          <span className="dw-ap" aria-label={`行动点 ${state.ap}`}>
            {Array.from({ length: AP_PER_TURN }).map((_, i) => (
              <i key={i} className={`dw-ap-dot ${i < state.ap ? 'is-on' : ''}`} />
            ))}
          </span>
        </div>

        <div className="dw-players">
          <div className="dw-player-row">
            <span className="dw-player-name">你</span>
            <HpRow hp={human.hp} name="你" />
            <span className="dw-stat" title="手上的浮萍">
              <DuckweedGlyph /> {human.duckweed}
            </span>
            <span className="dw-stat" title="手上的隔板">
              <WallGlyph /> {human.walls}
            </span>
            <span className="dw-stat" title="场上中央格">
              中央 {humanCenter}/9
            </span>
          </div>
          <div className="dw-player-row is-ai">
            <span className="dw-player-name">电脑</span>
            <HpRow hp={ai.hp} name="电脑" />
            <span className="dw-stat">
              <DuckweedGlyph /> {ai.duckweed}
            </span>
            <span className="dw-stat">
              <WallGlyph /> {ai.walls}
            </span>
            <span className="dw-stat">中央 {aiCenter}/9</span>
          </div>
        </div>

        <div className="dw-actions">
          <ActionButton
            icon={<DuckweedGlyph />}
            label="放浮萍"
            active={mode === 'duckweed'}
            disabled={!canAct || human.duckweed <= 0}
            onClick={() => toggleMode('duckweed')}
          />
          <ActionButton
            icon={<DuckweedGlyph />}
            label="拆浮萍"
            active={mode === 'removeDuckweed'}
            disabled={!canAct || !state.duckweeds.some((d) => canRemoveDuckweed(state, { x: d.x, y: d.y }))}
            onClick={() => toggleMode('removeDuckweed')}
          />
          <ActionButton
            icon={<DuckweedGlyph />}
            label="跳浮萍"
            active={mode === 'jump'}
            disabled={!canAct || !state.duckweeds.some((d) => canJump(state, { x: d.x, y: d.y }))}
            onClick={() => toggleMode('jump')}
          />
          <ActionButton
            icon={<BowGlyph />}
            label="射击"
            active={mode === 'shoot'}
            disabled={!canAct || state.shotUsed}
            onClick={() => toggleMode('shoot')}
          />
          <ActionButton
            icon={<WallGlyph />}
            label="放隔板"
            active={mode === 'wall'}
            disabled={!canAct || human.walls <= 0 || humanWalls >= WALLS_ON_BOARD_MAX}
            onClick={() => toggleMode('wall')}
          />
          <ActionButton
            icon={<WallGlyph />}
            label="拆隔板"
            active={mode === 'removeWall'}
            disabled={!canAct || !state.partitions.some((p) => canRemoveWall(state, p.id))}
            onClick={() => toggleMode('removeWall')}
          />
          <ActionButton
            icon={<WallGlyph />}
            label="转隔板"
            active={mode === 'rotateWall'}
            disabled={!canAct || !state.partitions.some((p) => p.owner === 0 && dist(human.pos, p) <= REACH)}
            onClick={() => {
              toggleMode('rotateWall');
              setSelectedWallId(null);
            }}
          />
          <ActionButton
            icon={<DuckweedGlyph />}
            label="取 3 浮萍"
            cost="1"
            disabled={!canAct}
            onClick={() => run({ type: 'buyDuckweed' })}
          />
          <ActionButton
            icon={<WallGlyph />}
            label="取 1 隔板"
            cost="1"
            disabled={!canAct}
            onClick={() => run({ type: 'buyWall' })}
          />
        </div>

        <button
          type="button"
          className="btn btn-small dw-end"
          disabled={!canAct}
          onClick={() => run({ type: 'endTurn' })}
        >
          结束回合
        </button>

        <p className="dw-hint">
          {state.phase === 'setup'
            ? '先摆障碍：点击自己半场的格子。'
            : state.current === 1
              ? '电脑正在思考…'
              : mode === 'shoot'
                ? state.shotUsed
                  ? '本回合已经射过一箭，换别的动作吧。'
                  : '移动鼠标瞄准，点一下开火（散布 ±6°，每回合限一箭）。'
                : mode === 'rotateWall'
                  ? selectedWallId === null
                    ? '点一块自己的隔板，再点目标边。'
                    : '这块隔板属于虚线高亮的格子：点它另一条边。'
                  : mode === 'wall'
                    ? '点格子边上的圆点立隔板。'
                    : mode === 'idle'
                      ? human.duckweed === 0
                        ? '手上没有浮萍了：先点「取 3 浮萍」，再铺路跳过去。'
                        : '每个动作 1 点，一回合 3 点。Esc 取消选择。'
                      : '点高亮的位置执行。'}
        </p>

        <div className="dw-log">
          {state.log.slice(0, 4).map((line, index) => (
            <p key={`${line}-${index}`} className="dw-log-line">
              {line}
            </p>
          ))}
        </div>

        <div className="dw-legend">
          <span>
            <DuckweedGlyph /> 浮萍（跳台）
          </span>
          <span>
            <WallGlyph /> 隔板（挡子弹）
          </span>
          <span>
            <RockGlyph /> 障碍（挡人挡弹）
          </span>
        </div>
      </aside>
    </div>
  );
}
