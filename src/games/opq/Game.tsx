import { useEffect, useMemo, useRef, useState } from 'react';
import './opq.css';
import { Tutorial } from './Tutorial';
import type { GameProps } from '../types';
import {
  AccuracyGlyph,
  ChestGlyph,
  DoveApothecaryGlyph,
  DoveBossGlyph,
  DoveHeroGlyph,
  DoveMinionGlyph,
  DoveScribeGlyph,
  DoveTraderGlyph,
  GoldGlyph,
  PotionGlyph,
  PurseGlyph,
  RerollGlyph,
  ScrollGlyph,
  StrengthGlyph,
} from '../../kit';
import {
  ACT_SUBTITLES,
  ACT_TITLES,
  APOTHECARY_ITEMS,
  COMBO_LABEL,
  enemyList,
  EQUIPMENT,
  FACE_VALUES,
  HEROES,
  SCRIBE_ITEMS,
} from './core/data';
import type { ComboKind, Die, Equipment, FaceValue, MerchantItem, RunState } from './core/types';
import {
  buyEquipment,
  buyItem,
  createRun,
  currentEnemy,
  detectCombos,
  findCombo,
  forfeitFight,
  leaveShop,
  mulberry32,
  outcomeOf,
  payOffEquipment,
  rerollDice,
  rerollMaxOf,
  rerollShopDice,
  scoreCombo,
  settleFight,
  shopCost,
  startEndless,
  startShop,
  toggleKeep,
} from './core/rules';

const SAVE_KEY = 'run.v1';

const PIPS: Record<FaceValue, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2],
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2],
  ],
};

function DieFace({ die, onClick, small }: { die: Die; onClick?: () => void; small?: boolean }) {
  return (
    <button
      type="button"
      className={`opq-die${die.keep ? ' is-keep' : ''}${die.rerolled ? ' is-new' : ''}${small ? ' is-small' : ''}`}
      onClick={onClick}
      disabled={!onClick}
      aria-label={`骰子 ${die.value}${die.keep ? '（已保留）' : ''}`}
    >
      <span className="opq-die-grid">
        {PIPS[die.value].map(([col, row]) => (
          <span key={`${col}-${row}`} className="opq-pip" style={{ gridColumn: col + 1, gridRow: row + 1 }} />
        ))}
      </span>
    </button>
  );
}

function SheetPanel({ run }: { run: RunState }) {
  return (
    <div className="opq-sheet">
      <h3 className="opq-sub">骰面数值</h3>
      <table className="opq-table">
        <thead>
          <tr>
            <th>面</th>
            <th>力量</th>
            <th>精准</th>
            <th>金币</th>
          </tr>
        </thead>
        <tbody>
          {FACE_VALUES.map((f) => (
            <tr key={f}>
              <td className="opq-face-cell">{f}</td>
              <td>{run.sheet.face[f].strength}</td>
              <td>{run.sheet.face[f].accuracy}</td>
              <td>{run.sheet.face[f].gold}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="opq-sub">骰型数值</h3>
      <table className="opq-table">
        <thead>
          <tr>
            <th>骰型</th>
            <th>力量</th>
            <th>精准</th>
            <th>金币</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(COMBO_LABEL) as ComboKind[]).map((k) => (
            <tr key={k}>
              <td>{COMBO_LABEL[k]}</td>
              <td>{run.sheet.combo[k].strength}</td>
              <td>{run.sheet.combo[k].accuracy}</td>
              <td>{run.sheet.combo[k].gold}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {run.owned.length > 0 && (
        <>
          <h3 className="opq-sub">已获得装备</h3>
          <ul className="opq-owned">
            {run.owned.map((id) => {
              const eq = EQUIPMENT.find((e) => e.id === id);
              return <li key={id}>{eq?.name ?? id}</li>;
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function HeroPick({ onPick }: { onPick: (id: RunState['hero'], difficulty: RunState['difficulty']) => void }) {
  const [difficulty, setDifficulty] = useState<RunState['difficulty']>('original');
  return (
    <div className="opq-heroes">
      <p className="muted">先挑一只斑鸠出发。三只的开局能力不同，其余规则一样。</p>
      <div className="opq-difficulty">
        <span className="opq-label">难度</span>
        <button
          type="button"
          className={`btn btn-small${difficulty === 'original' ? ' btn-primary' : ''}`}
          onClick={() => setDifficulty('original')}
        >
          原作阈值（标准）
        </button>
        <button
          type="button"
          className={`btn btn-small${difficulty === 'relaxed' ? ' btn-primary' : ''}`}
          onClick={() => setDifficulty('relaxed')}
        >
          轻松模式（第三幕 ×0.75）
        </button>
        <span className="small muted">
          {difficulty === 'original' ? '完全照游戏表：第三幕 800 / 1100 / 1400 / 2000。' : '第三幕阈值 ×0.75：600 / 825 / 1050 / 1500。'}
        </span>
      </div>
      <div className="opq-hero-grid">
        {HEROES.map((h) => (
          <button key={h.id} type="button" className="opq-hero-card" onClick={() => onPick(h.id, difficulty)}>
            <DoveHeroGlyph className="opq-hero-art" />
            <span className="opq-hero-name">{h.name}</span>
            <span className="opq-hero-ability">{h.ability}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function OpqGame({ api }: GameProps) {
  const seed = useRef(Math.floor(Math.random() * 1_000_000_000));
  const rng = useRef(mulberry32(seed.current));
  const [run, setRun] = useState<RunState | null>(() => api.storage.load<RunState | null>(SAVE_KEY, null));
  const [combo, setCombo] = useState<ComboKind | null>(null);
  const [shopSel, setShopSel] = useState<number[]>([]);
  const [picking, setPicking] = useState<{ item: MerchantItem; dieIds: number[]; amount: number } | null>(null);
  const [touring, setTouring] = useState(false);
  const autoTour = useRef(false);

  useEffect(() => {
    if (run) api.storage.save(SAVE_KEY, run);
    else api.storage.remove(SAVE_KEY);
  }, [api, run]);

  useEffect(() => {
    if (!run || autoTour.current) return;
    if (run.phase !== 'battle') return;
    if (api.storage.load<boolean>('tutorial.v1', false)) return;
    autoTour.current = true;
    setTouring(true);
  }, [api, run]);

  const closeTutorial = () => {
    setTouring(false);
    api.storage.save('tutorial.v1', true);
  };

  const enemies = useMemo(() => enemyList(run?.difficulty ?? 'original'), [run?.difficulty]);
  const enemy = useMemo(() => (run ? currentEnemy(run, enemies) : null), [run, enemies]);

  const options = useMemo(() => (run ? detectCombos(run.dice) : []), [run]);

  // 骰子变化后自动选一个战力最高的骰型
  useEffect(() => {
    if (!run || !enemy || run.phase !== 'battle') return;
    const opts = detectCombos(run.dice);
    if (opts.length === 0) {
      setCombo(null);
      return;
    }
    let best: ComboKind | null = null;
    let bestPower = -1;
    for (const opt of opts) {
      const s = scoreCombo(run, enemy, opt, { rerollsLeft: run.rerollsLeft });
      if (s.power > bestPower) {
        bestPower = s.power;
        best = opt.combo;
      }
    }
    setCombo((prev) => (best !== null && (prev === null || opts.every((o) => o.combo !== prev)) ? best : prev));
  }, [run, enemy]);

  const selected = combo && run && enemy ? findCombo(run.dice, combo) : null;
  const preview = run && enemy && selected ? scoreCombo(run, enemy, selected, { rerollsLeft: run.rerollsLeft }) : null;
  const predicted = preview && enemy ? outcomeOf(preview.power, enemy.threshold) : null;

  const startRun = (heroId: RunState['hero'], difficulty: RunState['difficulty']) => {
    setCombo(null);
    setRun(createRun(heroId, rng.current, difficulty));
  };

  const doReroll = () => {
    if (!run) return;
    setRun(rerollDice(run, rng.current));
  };

  const doSettle = () => {
    if (!run || !combo) return;
    setRun(settleFight(run, enemies, combo));
  };

  const goShop = () => {
    if (!run) return;
    setShopSel([]);
    setRun(startShop(run, rng.current));
  };

  const nextFight = () => {
    if (!run) return;
    setShopSel([]);
    setRun(leaveShop(run, rng.current));
  };

  const toggleShopDie = (id: number) => {
    setShopSel((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const doShopReroll = () => {
    if (!run) return;
    const next = rerollShopDice(run, rng.current, shopSel);
    if (next === run) {
      api.toast('先选要重掷的骰子（本场重掷已经用完了）', 'warn');
      return;
    }
    setRun(next);
  };

  const tryBuyItem = (item: MerchantItem) => {
    if (!run) return;
    if (shopSel.length !== 1) {
      api.toast('先选 1 颗骰子，再点商品', 'warn');
      return;
    }
    if (item.upgrade?.kind === 'pickFace') {
      setPicking({ item, dieIds: shopSel, amount: item.upgrade?.kind === 'pickFace' ? item.upgrade.amount : 1 });
      return;
    }
    const res = buyItem(run, item.id, shopSel);
    if (!res.ok) {
      api.toast(res.reason, 'warn');
      return;
    }
    setRun(res.state);
    setShopSel([]);
    api.toast(`买下 ${item.name}：${res.note}`, 'success');
  };

  const tryBuyEquipment = (eq: Equipment) => {
    if (!run) return;
    if (shopSel.length !== 2) {
      api.toast('装备需要两颗骰子相加', 'warn');
      return;
    }
    const res = buyEquipment(run, eq.id, shopSel);
    if (!res.ok) {
      api.toast(res.reason, 'warn');
      return;
    }
    setRun(res.state);
    setShopSel([]);
    api.toast(`买下 ${eq.name}：${eq.blurb}`, 'success');
  };

  const confirmPick = (face: FaceValue) => {
    if (!run || !picking) return;
    const res = buyItem(run, picking.item.id, picking.dieIds, face);
    if (!res.ok) {
      api.toast(res.reason, 'warn');
      setPicking(null);
      return;
    }
    setRun(res.state);
    setShopSel([]);
    setPicking(null);
    api.toast(`买下 ${picking.item.name}：${res.note}`, 'success');
  };

  if (!run) {
    return (
      <div className="panel opq-hero-panel">
        <div className="panel-head">
          <h2>一页任务</h2>
          <span className="badge">单人 · 45 分钟</span>
        </div>
        <HeroPick onPick={startRun} />
      </div>
    );
  }

  const rerollCap = rerollMaxOf(run);
  const actTitle = ACT_TITLES[Math.min(2, run.act)];
  const progress = run.enemySlot;

  return (
    <div className="opq">
      <div className="opq-main">
        <div className="opq-top panel" data-tour="top">
          <div className="opq-top-row">
            <div>
              <span className="opq-act">{actTitle}</span>
              <span className="small muted"> · {ACT_SUBTITLES[Math.min(2, run.act)]}</span>
            </div>
            <div className="opq-top-actions">
              <button type="button" className="btn btn-tiny btn-ghost" onClick={() => setTouring(true)}>
                怎么玩
              </button>
              <div className="opq-purse">
                <PurseGlyph className="opq-icon" />
                <strong>{run.gold}</strong>
                <span className="small muted">金币</span>
              </div>
            </div>
          </div>
          <div className="opq-progress">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`opq-step${i < progress ? ' is-done' : ''}${i === progress ? ' is-now' : ''}${i === 3 ? ' is-boss' : ''}`}
              >
                {i === 3 ? 'Boss' : i + 1}
              </span>
            ))}
          </div>
        </div>

        {run.phase === 'battle' && enemy && (
          <>
            <div className="opq-enemy panel" data-tour="enemy">
              <div className="opq-enemy-art">
                {enemy.boss ? <DoveBossGlyph className="opq-art" /> : <DoveMinionGlyph className="opq-art" />}
              </div>
              <div className="opq-enemy-body">
                <div className="opq-enemy-name">
                  {enemy.name}
                  <span className="badge opq-threshold">阈值 {enemy.threshold}</span>
                </div>
                <p className="small muted">{enemy.subtitle}</p>
                {enemy.boss && <p className="opq-boss-rule">{enemy.boss.text}</p>}
                {enemy.boss?.kind === 'suppressEquipment' && !run.paidOff && (
                  <button
                    type="button"
                    className="btn btn-small"
                    disabled={run.gold < 40}
                    onClick={() => setRun(payOffEquipment(run))}
                  >
                    支付 40 金币保住装备（{run.gold < 40 ? '金币不够' : `现有 ${run.gold}`}）
                  </button>
                )}
              </div>
            </div>

            <div className="opq-dice panel" data-tour="dice">
              <div className="opq-dice-head">
                <span className="opq-label">骰子</span>
                <span className="opq-rerolls" data-tour="rerolls" title="重掷格：用完就没有了">
                  {Array.from({ length: rerollCap }, (_, i) => (
                    <span key={i} className={`opq-reroll-box${i < run.rerollsLeft ? ' is-full' : ''}`}>
                      <RerollGlyph className="opq-reroll-icon" />
                    </span>
                  ))}
                  <span className="small muted">剩 {run.rerollsLeft} 次</span>
                </span>
              </div>
              <div className="opq-dice-row">
                {run.dice.map((d) => (
                  <DieFace key={d.id} die={d} onClick={() => setRun(toggleKeep(run, d.id))} />
                ))}
              </div>
              <div className="opq-dice-actions">
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={doReroll}
                  disabled={run.rerollsLeft <= 0 || run.dice.every((d) => d.keep)}
                >
                  重掷未保留的骰子
                </button>
                <span className="small muted">点骰子＝保留；重掷只动没被保留的。</span>
              </div>
            </div>

            <div className="opq-combos panel" data-tour="combos">
              <div className="opq-label">选一个骰型</div>
              {options.length === 0 ? (
                <div className="opq-nocombo">
                  <p className="small muted">这五颗骰子凑不出任何骰型。</p>
                  {run.rerollsLeft > 0 ? (
                    <p className="small muted">先重掷一次再试。</p>
                  ) : (
                    <button type="button" className="btn btn-small" onClick={() => setRun(forfeitFight(run, enemies))}>
                      认输，本场算失败
                    </button>
                  )}
                </div>
              ) : (
                <div className="opq-combo-grid">
                  {options.map((opt) => {
                    const s = scoreCombo(run, enemy, opt, { rerollsLeft: run.rerollsLeft });
                    const o = outcomeOf(s.power, enemy.threshold);
                    return (
                      <button
                        key={opt.combo}
                        type="button"
                        className={`opq-combo${combo === opt.combo ? ' is-active' : ''} is-${o}`}
                        onClick={() => setCombo(opt.combo)}
                      >
                        <span className="opq-combo-name">{COMBO_LABEL[opt.combo]}</span>
                        <span className="opq-combo-dice">{[...opt.values].sort().join(' · ')}</span>
                        <span className="opq-combo-power">{s.power}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {preview && (
              <div className={`opq-preview panel is-${predicted}`} data-tour="preview">
                <div className="opq-formula">
                  <span className="opq-formula-cell">
                    <StrengthGlyph className="opq-icon" />
                    {preview.strength}
                    <em className="small muted">
                      （面 {preview.faceStrength} + 型 {preview.comboStrength}）
                    </em>
                  </span>
                  <span className="opq-times">×</span>
                  <span className="opq-formula-cell">
                    <AccuracyGlyph className="opq-icon" />
                    {preview.accuracy}
                    <em className="small muted">
                      （面 {preview.faceAccuracy} + 型 {preview.comboAccuracy}）
                    </em>
                  </span>
                  <span className="opq-times">=</span>
                  <span className="opq-power">{preview.power}</span>
                </div>
                <div className="opq-outcome">
                  {predicted === 'critical' && '大胜：按 2 倍阈值，开宝箱！'}
                  {predicted === 'victory' && '胜利：够阈值了。'}
                  {predicted === 'defeat' && `差距 ${enemy.threshold - preview.power} 点：再来一次重掷？`}
                  <span className="small muted"> 骰面金币 {preview.gold}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={doSettle}
                  disabled={!selected}
                >
                  结算这场战斗
                </button>
              </div>
            )}
          </>
        )}

        {run.phase === 'result' && run.result && enemy && (
          <div className={`opq-result panel is-${run.result.outcome}`} data-tour="result">
            <h2 className="opq-result-title">
              {run.result.outcome === 'critical' && '大胜！'}
              {run.result.outcome === 'victory' && '胜利'}
              {run.result.outcome === 'defeat' && '失败'}
            </h2>
            <p className="muted small">对手：{enemy.name}（阈值 {run.result.threshold}）</p>
            <ul className="opq-rewards">
              <li>
                战力 {run.result.score.power} · {COMBO_LABEL[run.result.score.combo]}（
                {run.result.score.usedDice.join(' · ')}）
              </li>
              <li>
                <GoldGlyph className="opq-icon" /> 金币 +{run.result.rewardGold}
              </li>
              {run.result.chestGold > 0 && (
                <li>
                  <ChestGlyph className="opq-icon" /> 宝箱 +{run.result.chestGold}
                </li>
              )}
              {run.result.notes.map((n) => (
                <li key={n} className="muted small">
                  {n}
                </li>
              ))}
            </ul>
            <p className="small muted">下一步：掷 {run.result.shopDice} 颗骰子逛商店。</p>
            <button type="button" className="btn btn-primary" onClick={goShop}>
              去商店
            </button>
          </div>
        )}

        {run.phase === 'shop' && run.shop && (
          <div className="opq-shop panel">
            <div className="opq-shop-head">
              <div>
                <strong>商人时间</strong>
                <span className="small muted"> 选骰子 → 点商品；装备要两颗骰子之和</span>
              </div>
              <div className="opq-purse">
                <PurseGlyph className="opq-icon" />
                <strong>{run.gold}</strong>
              </div>
            </div>

            <div className="opq-shop-dice" data-tour="shop-dice">
              {run.shop.dice.map((d) => (
                <DieFace
                  key={d.id}
                  small
                  die={{ id: d.id, value: d.value, keep: shopSel.includes(d.id), rerolled: false }}
                  onClick={d.usedOn ? undefined : () => toggleShopDie(d.id)}
                />
              ))}
              {run.shop.dice.every((d) => d.usedOn) && <span className="small muted">骰子用完了</span>}
            </div>
            <div className="opq-shop-reroll">
              <button
                type="button"
                className="btn btn-small"
                onClick={doShopReroll}
                disabled={run.rerollsLeft <= 0 || shopSel.length === 0}
              >
                重掷选中的骰子
              </button>
              <span className="small muted">
                本场还剩 {run.rerollsLeft} 次重掷，可以在商店里换掉 1 颗或多颗骰子。
              </span>
            </div>

            <section className="opq-merchant" data-tour="shop-scribe">
            <h3 className="opq-sub">
              <DoveScribeGlyph className="opq-icon" /> 无面书记 · 强化骰面 <ScrollGlyph className="opq-icon opq-icon-dim" />
            </h3>
            <div className="opq-items">
              {SCRIBE_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="opq-item"
                  onClick={() => tryBuyItem(item)}
                  disabled={run.gold < shopCost(run, item)}
                  title={`需要骰点 ${item.die} · ${item.cost} 金币`}
                >
                  <span className="opq-item-top">
                    <span className="opq-item-die">{item.die}</span>
                    <span className="opq-item-cost">{shopCost(run, item)}</span>
                  </span>
                  <span className="opq-item-name">{item.name}</span>
                  <span className="opq-item-blurb">{item.blurb}</span>
                </button>
              ))}
            </div>
            </section>

            <section className="opq-merchant" data-tour="shop-apothecary">
            <h3 className="opq-sub">
              <DoveApothecaryGlyph className="opq-icon" /> 药剂师 · 强化骰型 <PotionGlyph className="opq-icon opq-icon-dim" />
            </h3>
            <div className="opq-items">
              {APOTHECARY_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="opq-item"
                  onClick={() => tryBuyItem(item)}
                  disabled={run.gold < shopCost(run, item)}
                  title={`需要骰点 ${item.die} · ${item.cost} 金币`}
                >
                  <span className="opq-item-top">
                    <span className="opq-item-die">{item.die}</span>
                    <span className="opq-item-cost">{shopCost(run, item)}</span>
                  </span>
                  <span className="opq-item-name">{item.name}</span>
                  <span className="opq-item-blurb">{item.blurb}</span>
                </button>
              ))}
            </div>
            </section>

            <section className="opq-merchant" data-tour="shop-marie">
            <h3 className="opq-sub">
              <DoveTraderGlyph className="opq-icon" /> 流浪斑鸠玛丽 · 装备（两骰之和）
            </h3>
            <div className="opq-items">
              {EQUIPMENT.map((eq) => {
                const sold = run.owned.includes(eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    className={`opq-item${sold ? ' is-sold' : ''}`}
                    onClick={() => tryBuyEquipment(eq)}
                    disabled={sold || run.gold < eq.cost}
                    title={`两骰之和 ${eq.total} · ${eq.cost} 金币`}
                  >
                    <span className="opq-item-top">
                      <span className="opq-item-die">{eq.total}</span>
                      <span className="opq-item-cost">{eq.cost}</span>
                    </span>
                    <span className="opq-item-name">{eq.name}</span>
                    <span className="opq-item-blurb">{eq.blurb}</span>
                    {sold && <span className="opq-item-sold">已拥有</span>}
                  </button>
                );
              })}
            </div>
            </section>

            <div className="opq-shop-actions" data-tour="shop-next">
              <button type="button" className="btn btn-primary" onClick={nextFight}>
                继续冒险 →
              </button>
              <span className="small muted">没花完的金币会留到下一场。</span>
            </div>
          </div>
        )}

        {(run.phase === 'won' || run.phase === 'lost') && (
          <div className={`opq-result panel is-${run.phase === 'won' ? 'critical' : 'defeat'}`}>
            <h2 className="opq-result-title">{run.phase === 'won' ? '三幕通关！' : '冒险结束'}</h2>
            <p className="muted">
              {run.phase === 'won'
                ? `你带着 ${run.gold} 金币走出了巨龙的宝库。`
                : '你在 Boss 面前倒下了，下次换个打法。'}
            </p>
            <div className="opq-result-actions">
              {run.phase === 'won' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setRun(startEndless(run, rng.current))}
                >
                  继续无尽（阈值 ×10）
                </button>
              )}
              <button type="button" className={run.phase === 'won' ? 'btn' : 'btn btn-primary'} onClick={() => setRun(null)}>
                再来一局
              </button>
              <button type="button" className="btn" onClick={() => api.exit()}>
                回大厅
              </button>
            </div>
          </div>
        )}

        {picking && (
          <div className="opq-picker panel">
            <strong>给哪个骰面 +{picking.amount}</strong>
            <span className="small muted"> {picking.item.name}</span>
            <div className="opq-picker-row">
              {FACE_VALUES.map((f) => (
                <button key={f} type="button" className="btn btn-small" onClick={() => confirmPick(f)}>
                  面 {f}
                </button>
              ))}
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setPicking(null)}>
                取消
              </button>
            </div>
          </div>
        )}
      </div>

      <aside className="opq-side">
        <div className="panel opq-log">
          <h3 className="opq-sub">记录</h3>
          <ul>
            {run.log.slice(-8).map((line, i) => (
              <li key={`${i}-${line}`} className="small">
                {line}
              </li>
            ))}
          </ul>
        </div>
        <SheetPanel run={run} />
      </aside>

      <Tutorial phase={run.phase} open={touring} onClose={closeTutorial} />
    </div>
  );
}


