import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../lib/rng';
import { AI_FORGET_CHANCE, chooseAiAction } from './ai';
import { applyAction, createGame } from './rules';
import type { Card, CardColor, GameState } from './types';
import type { Rng } from '../../../lib/rng';

function num(color: CardColor, value: number, id: number): Card {
  return { id, kind: 'number', color, value };
}

function stateOf(hands: Card[][], top: Card, extra: Partial<GameState> = {}): GameState {
  return {
    players: hands.map((hand, seat) => ({
      seat,
      name: `P${seat + 1}`,
      isAI: seat !== 0,
      hand: [...hand],
      called: false,
      vulnerable: false,
      score: 0,
    })),
    drawPile: [],
    discard: [top],
    activeColor: top.color,
    direction: 1,
    current: 0,
    pending: null,
    drawnCardId: null,
    phase: 'playing',
    round: 1,
    roundWinner: null,
    matchWinner: null,
    targetScore: 0,
    stackDraw: false,
    lastRoundPoints: 0,
    turn: 0,
    log: [],
    ...extra,
  };
}

function deckCards(state: GameState): number[] {
  return [
    ...state.drawPile.map((card) => card.id),
    ...state.discard.map((card) => card.id),
    ...state.players.flatMap((player) => player.hand.map((card) => card.id)),
  ];
}

/** 让电脑自己把这一局打完，顺便盯住「动作一定合法」「牌一张不丢」。 */
function playOut(start: GameState, rng: Rng): GameState {
  let state = start;
  for (let step = 0; step < 5000; step += 1) {
    if (state.phase !== 'playing') return state;
    const action = chooseAiAction(state, state.current, rng);
    expect(action, `第 ${step} 步电脑没给出动作`).not.toBeNull();
    if (!action) return state;
    const result = applyAction(state, action, rng);
    expect(result.ok, `第 ${step} 步被拒：${result.reason ?? ''}`).toBe(true);
    state = result.state;
  }
  return state;
}

describe('电脑玩家', () => {
  it('手里剩两张、轮到自己时会先喊「最后一张」', () => {
    const state = stateOf(
      [
        [num('red', 3, 1), num('red', 5, 2)],
        [num('green', 2, 3)],
      ],
      num('red', 7, 4),
    );
    const action = chooseAiAction(state, 0, () => 0.5);
    expect(action).toEqual({ type: 'callLast', seat: 0 });
    expect(0.5).toBeGreaterThanOrEqual(AI_FORGET_CHANCE);
  });

  it('运气不好会忘喊，但牌照出', () => {
    const state = stateOf(
      [
        [num('red', 3, 1), num('red', 5, 2)],
        [num('green', 2, 3)],
      ],
      num('red', 7, 4),
    );
    const action = chooseAiAction(state, 0, () => 0.01);
    expect(action?.type).toBe('play');
  });

  it('只剩一张被亮出「抓」时会补救', () => {
    const state = stateOf(
      [
        [num('red', 3, 1)],
        [num('green', 2, 3)],
      ],
      num('red', 7, 4),
    );
    state.players[0].vulnerable = true;
    expect(chooseAiAction(state, 0, () => 0.1)).toEqual({ type: 'callLast', seat: 0 });
  });

  it('有牌能出就出，接不上就摸', () => {
    const playable = stateOf(
      [
        [num('red', 3, 1)],
        [num('green', 2, 3)],
      ],
      num('red', 7, 4),
    );
    expect(chooseAiAction(playable, 0, () => 0.9)?.type).toBe('play');

    const stuck = stateOf(
      [
        [num('blue', 3, 1)],
        [num('green', 2, 3)],
      ],
      num('red', 7, 4),
    );
    expect(chooseAiAction(stuck, 0, () => 0.9)).toEqual({ type: 'draw', seat: 0 });
  });

  it('不是自己的回合就不动手', () => {
    const state = stateOf(
      [
        [num('red', 3, 1)],
        [num('green', 2, 3)],
      ],
      num('red', 7, 4),
      { current: 1 },
    );
    expect(chooseAiAction(state, 0, () => 0.9)).toBeNull();
  });
});

describe('电脑自对局', () => {
  for (const players of [2, 4, 8]) {
    it(`${players} 人：几局都能分出胜负，牌一张不丢`, () => {
      for (let seed = 1; seed <= 3; seed += 1) {
        const rng = mulberry32(seed * 31 + players);
        const start = createGame({
          playerCount: players,
          rng,
          aiSeats: Array.from({ length: players }, () => true),
        });
        const end = playOut(start, rng);

        expect(end.phase).toBe('roundOver');
        expect(end.roundWinner).not.toBeNull();
        expect(end.players[end.roundWinner ?? 0].hand).toHaveLength(0);

        const ids = deckCards(end);
        expect(ids).toHaveLength(108);
        expect(new Set(ids).size).toBe(108);

        const winner = end.players[end.roundWinner ?? 0];
        const others = end.players
          .filter((player) => player.seat !== winner.seat)
          .reduce((sum, player) => sum + player.hand.length, 0);
        expect(winner.score).toBeGreaterThan(0);
        expect(others).toBeGreaterThan(0);
      }
    });
  }

  it('先到 500 分的整场能打完', () => {
    const rng = mulberry32(20261129);
    let state = createGame({
      playerCount: 4,
      rng,
      aiSeats: [true, true, true, true],
      targetScore: 500,
    });

    let rounds = 0;
    while (state.phase !== 'matchOver' && rounds < 40) {
      state = playOut(state, rng);
      if (state.phase === 'roundOver') {
        const next = applyAction(state, { type: 'nextRound' }, rng);
        expect(next.ok).toBe(true);
        state = next.state;
      }
      rounds += 1;
    }

    expect(state.phase).toBe('matchOver');
    expect(state.matchWinner).not.toBeNull();
    expect(state.players[state.matchWinner ?? 0].score).toBeGreaterThanOrEqual(500);
  });
});
