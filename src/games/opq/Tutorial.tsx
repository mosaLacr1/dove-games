import { useEffect, useMemo, useState } from 'react';
import type { Phase } from './core/types';

export interface TutorialStep {
  id: string;
  /** 这一步只在哪个阶段出现 */
  phase: Phase;
  /** 对应元素上的 data-tour 值 */
  target: string;
  title: string;
  body: string;
}

/**
 * 新手引导的文案。每一步都指向界面上的真实控件：
 * 找不到元素时会自动跳到下一步，所以文案改了也不会卡住。
 */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'top',
    phase: 'battle',
    target: 'top',
    title: '你在第几幕',
    body: '这一条是进度：第 1、2、3 只是普通小怪，第 4 只是 Boss。右边是你的钱袋，买强化全靠它。',
  },
  {
    id: 'enemy',
    phase: 'battle',
    target: 'enemy',
    title: '这一场的及格线',
    body: '「阈值」就是及格线：战力达到它才算赢，达到两倍就是大胜。Boss 还会多一行特殊能力，打完 Boss 就进下一幕。',
  },
  {
    id: 'rerolls',
    phase: 'battle',
    target: 'rerolls',
    title: '重掷：每场只有几次',
    body: '绿色的方块是你这场还能重掷的次数，用完就没了（卷轴和装备能加）。下一场战斗会重新给满。',
  },
  {
    id: 'dice',
    phase: 'battle',
    target: 'dice',
    title: '点骰子 = 保留',
    body: '先点你想留下的骰子（会变绿），再按「重掷未保留的骰子」，只会换掉没被点的那几颗。也可以全都不留、一次全换。',
  },
  {
    id: 'combos',
    phase: 'battle',
    target: 'combos',
    title: '选一个骰型',
    body: '五颗骰子能凑出几种骰型，这里会列出来，每张卡上是它现在的战力。骰型只算用到的骰子，没用到的不参与计算。',
  },
  {
    id: 'preview',
    phase: 'battle',
    target: 'preview',
    title: '力量 × 精准 = 战力',
    body: '左边大数字是战力：总力量乘总精准。达到阈值的两倍会变成大胜（多开一个宝箱）。确认无误就点「结算这场战斗」。',
  },
  {
    id: 'result',
    phase: 'result',
    target: 'result',
    title: '结算：赢多少、逛几次店',
    body: '胜利时每个没用的重掷给你 3 金币，大胜还开宝箱。下一步按结果掷 3～5 颗骰子去商店：失败 3 颗、胜利 4 颗、大胜 5 颗。',
  },
  {
    id: 'shop-dice',
    phase: 'shop',
    target: 'shop-dice',
    title: '商店骰子',
    body: '这些骰子就是你的「购买力」：买到商品后骰子会被用掉。战斗中没花完的重掷，现在可以点骰子再按「重掷选中的骰子」换掉。',
  },
  {
    id: 'shop-scribe',
    phase: 'shop',
    target: 'shop-scribe',
    title: '书记与药师：永久强化',
    body: '先选一颗骰子，再点商品：骰子点数必须和商品左上角的数字一致，付掉右上角的金币，就能永久加数值。同类商品可以反复买。',
  },
  {
    id: 'shop-marie',
    phase: 'shop',
    target: 'shop-marie',
    title: '玛丽的装备：两颗骰子相加',
    body: '装备要选两颗骰子，点数之和等于它左上角的数字才能买。每件装备每局只能拿一次，拿到的能力会一直生效。',
  },
  {
    id: 'shop-next',
    phase: 'shop',
    target: 'shop-next',
    title: '继续冒险',
    body: '买完就继续；没花完的金币会留到下一场。顺便打开右侧的「骰面数值 / 骰型数值」，看看刚才的强化加在哪里。',
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** 跟随界面元素的聚光灯式引导。 */
export function Tutorial({
  phase,
  open,
  onClose,
}: {
  phase: Phase;
  open: boolean;
  onClose: () => void;
}) {
  const steps = useMemo(() => TUTORIAL_STEPS.filter((s) => s.phase === phase), [phase]);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    setIndex(0);
  }, [phase]);

  const step = steps[Math.min(index, Math.max(0, steps.length - 1))];

  useEffect(() => {
    if (!open || !step) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!el) {
      // 元素不在（例如没有可选骰型）：自动跳到下一步
      if (index < steps.length - 1) setIndex(index + 1);
      else onClose();
      return;
    }
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const update = () => {
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    update();
    const timer = window.setInterval(update, 300);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, step, index, steps.length, onClose]);

  if (!open || steps.length === 0 || !step) return null;

  const cardOnTop = rect ? rect.top > window.innerHeight * 0.55 : false;
  const last = index >= steps.length - 1;

  return (
    <div className="opq-tour" role="dialog" aria-modal="false" aria-label="新手引导">
      <div
        className={`opq-tour-spot${rect ? '' : ' is-hidden'}`}
        style={
          rect
            ? { top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }
            : undefined
        }
      />
      <div className={`opq-tour-card${cardOnTop ? ' is-top' : ''}`}>
        <div className="opq-tour-head">
          <span className="opq-tour-count">
            {index + 1} / {steps.length}
          </span>
          <strong>{step.title}</strong>
        </div>
        <p className="opq-tour-body">{step.body}</p>
        <div className="opq-tour-actions">
          <button type="button" className="btn btn-tiny btn-ghost" onClick={onClose}>
            跳过引导
          </button>
          <span className="opq-tour-spacer" />
          <button
            type="button"
            className="btn btn-tiny"
            disabled={index === 0}
            onClick={() => setIndex(Math.max(0, index - 1))}
          >
            上一步
          </button>
          <button
            type="button"
            className="btn btn-tiny btn-primary"
            onClick={() => (last ? onClose() : setIndex(index + 1))}
          >
            {last ? '开始玩' : '下一步'}
          </button>
        </div>
      </div>
    </div>
  );
}
