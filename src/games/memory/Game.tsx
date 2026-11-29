import { useEffect, useRef, useState } from 'react';
import type { GameProps } from '../types';
import { CardsGlyph, DoveGlyph, ItemGlyph, TileGlyph } from '../../kit';
import {
  SIZES,
  createBoard,
  createDeck,
  flipCard,
  formatDuration,
  resolveMiss,
} from './core';
import type { BoardState, MemoryCard, PairKey, SizePreset } from './core';
import './memory.css';

const FLIP_BACK_MS = 780;

type SizeId = SizePreset['id'];

const NAMES: Record<PairKey, string> = {
  wood: '原木堆',
  stone: '石料',
  iron: '铁矿',
  gold: '金矿',
  diamond: '钻石',
  pickaxe: '镐',
  sword: '剑',
  shield: '盾',
  log: '木头',
  furnace: '熔炉',
  dove: '斑鸠',
  crafting: '工作台',
};

function FaceIcon({ pair }: { pair: PairKey }) {
  switch (pair) {
    case 'wood':
      return <TileGlyph kind="wood" />;
    case 'stone':
      return <TileGlyph kind="stone" />;
    case 'iron':
      return <TileGlyph kind="raw_iron_block" />;
    case 'gold':
      return <TileGlyph kind="gold_block" />;
    case 'diamond':
      return <TileGlyph kind="diamond" />;
    case 'pickaxe':
      return <ItemGlyph item="stone_pickaxe" />;
    case 'sword':
      return <ItemGlyph item="iron_sword" />;
    case 'shield':
      return <ItemGlyph item="shield" />;
    case 'log':
      return <ItemGlyph item="log" />;
    case 'furnace':
      return <ItemGlyph item="furnace" />;
    case 'crafting':
      return <ItemGlyph item="crafting_table" />;
    case 'dove':
    default:
      return <DoveGlyph owner={0} />;
  }
}

function presetOf(id: SizeId): SizePreset {
  return SIZES.find((size) => size.id === id) ?? SIZES[0];
}

export default function MemoryGame({ api }: GameProps) {
  const [sizeId, setSizeId] = useState<SizeId>('normal');
  const [deck, setDeck] = useState<MemoryCard[]>(() => createDeck(presetOf('normal').keys));
  const [board, setBoard] = useState<BoardState>(createBoard);
  const [status, setStatus] = useState<'idle' | 'playing' | 'won'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [bests, setBests] = useState<Record<string, number>>(() =>
    api.storage.load<Record<string, number>>('bests', {}),
  );

  const startedAt = useRef<number | null>(null);
  const flipTimer = useRef<number | null>(null);

  const best = bests[sizeId];

  const clearFlipTimer = () => {
    if (flipTimer.current !== null) {
      window.clearTimeout(flipTimer.current);
      flipTimer.current = null;
    }
  };

  useEffect(() => () => clearFlipTimer(), []);

  useEffect(() => {
    if (status !== 'playing') return;
    const timer = window.setInterval(() => {
      if (startedAt.current !== null) setElapsed(Date.now() - startedAt.current);
    }, 200);
    return () => window.clearInterval(timer);
  }, [status]);

  const startGame = (id: SizeId) => {
    clearFlipTimer();
    startedAt.current = null;
    setSizeId(id);
    setDeck(createDeck(presetOf(id).keys));
    setBoard(createBoard());
    setElapsed(0);
    setStatus('idle');
  };

  const finish = () => {
    const finalMs = startedAt.current === null ? elapsed : Date.now() - startedAt.current;
    setElapsed(finalMs);
    setStatus('won');

    const previous = bests[sizeId];
    if (previous === undefined || finalMs < previous) {
      const next = { ...bests, [sizeId]: finalMs };
      setBests(next);
      api.storage.save('bests', next);
      api.toast(`新纪录 ${formatDuration(finalMs)}`, 'success');
    } else {
      api.toast(`完成，用时 ${formatDuration(finalMs)}`, 'success');
    }
  };

  const flip = (uid: number) => {
    if (status === 'won') return;

    const result = flipCard(board, deck, uid);
    if (result.outcome === 'ignored') return;

    if (status === 'idle') {
      startedAt.current = Date.now();
      setStatus('playing');
    }

    setBoard(result.state);

    if (result.outcome === 'miss') {
      const missed = result.state;
      flipTimer.current = window.setTimeout(() => {
        setBoard(resolveMiss(missed));
        flipTimer.current = null;
      }, FLIP_BACK_MS);
    }

    if (result.outcome === 'win') finish();
  };

  const isOpen = (uid: number) => board.open.includes(uid) || board.matched.includes(uid);

  return (
    <div className="memory">
      <div className="memory-head">
        <div className="memory-sizes" role="group" aria-label="难度">
          {SIZES.map((size) => (
            <button
              key={size.id}
              type="button"
              className={`btn btn-small ${size.id === sizeId ? 'btn-primary' : ''}`}
              onClick={() => startGame(size.id)}
              aria-pressed={size.id === sizeId}
            >
              {size.label}
            </button>
          ))}
        </div>
        <div className="memory-stats">
          <span className="chip">用时 {formatDuration(elapsed)}</span>
          <span className="chip">步数 {board.moves}</span>
          <span className="chip">最佳 {best === undefined ? '—' : formatDuration(best)}</span>
        </div>
      </div>

      <p className="memory-hint">
        {status === 'idle'
          ? '翻开两张相同图案的牌，全部配对即完成。'
          : status === 'won'
            ? '这一局完成了。'
            : '继续找成对的图案。'}
      </p>

      <div className={`memory-board ${board.locked ? 'is-locked' : ''}`} aria-label="牌面">
        {deck.map((card) => {
          const opened = isOpen(card.uid);
          const matchedCard = board.matched.includes(card.uid);
          return (
            <button
              key={card.uid}
              type="button"
              className={[
                'memory-card',
                opened ? 'is-open' : '',
                matchedCard ? 'is-matched' : '',
                board.wrong.includes(card.uid) ? 'is-wrong' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => flip(card.uid)}
              disabled={matchedCard}
              aria-label={opened ? NAMES[card.key] : '未翻开的牌'}
            >
              {opened ? (
                <FaceIcon pair={card.key} />
              ) : (
                <span className="memory-back">
                  <DoveGlyph owner={0} />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {status === 'won' ? (
        <div className="panel memory-result">
          <div className="panel-head">
            <CardsGlyph className="glyph-lg" />
            <h3>配对完成</h3>
            <span className="small muted">
              {presetOf(sizeId).label} · {board.moves} 步 · {formatDuration(elapsed)}
            </span>
          </div>
          <div className="actions">
            <button type="button" className="btn btn-primary btn-small" onClick={() => startGame(sizeId)}>
              再来一局
            </button>
            <button type="button" className="btn btn-small" onClick={() => api.exit()}>
              回大厅
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
