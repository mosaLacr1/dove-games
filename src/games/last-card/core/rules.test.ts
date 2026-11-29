import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../../lib/rng';
import {
  COLORS,
  buildDeck,
  cardPoints,
  describeCard,
  handPoints,
  shuffle,
} from './deck';
import {
  CALL_WINDOW_MS,
  HAND_SIZE,
  MATCH_TARGET,
  applyAction,
  catchableSeats,
  createGame,
  isPlayable,
  matchesTop,
  playableCards,
} from './rules';
import type { Card, CardColor, GameState, PendingDraw } from './types';

let nextId = 1;

function num(color: CardColor, value: number): Card {
  return { id: nextId++, kind: 'number', color, value };
}

function act(kind: 'skip' | 'reverse' | 'draw2', color: CardColor): Card {
  return { id: nextId++, kind, color, value: null };
}

function wild(kind: 'wild' | 'wild4' = 'wild'): Card {
  return { id: nextId++, kind, color: null, value: null };
}

interface StateConfig {
  hands: Card[][];
  top: Card;
  current?: number;
  activeColor?: CardColor | null;
  stackDraw?: boolean;
  pending?: PendingDraw | null;
  drawPile?: Card[];
  extraDiscard?: Card[];
  drawnCardId?: number | null;
  scores?: number[];
  targetScore?: number;
  direction?: 1 | -1;
  called?: boolean[];
  vulnerable?: number[];
}

function stateOf(config: StateConfig): GameState {
  return {
    players: config.hands.map((hand, seat) => ({
      seat,
      name: `P${seat + 1}`,
      isAI: false,
      hand: [...hand],
      called: config.called?.[seat] ?? false,
      vulnerable: config.vulnerable?.includes(seat) ?? false,
      score: config.scores?.[seat] ?? 0,
    })),
    drawPile: config.drawPile ? [...config.drawPile] : [],
    discard: config.extraDiscard ? [...config.extraDiscard, config.top] : [config.top],
    activeColor: config.activeColor !== undefined ? config.activeColor : config.top.color,
    direction: config.direction ?? 1,
    current: config.current ?? 0,
    pending: config.pending ?? null,
    drawnCardId: config.drawnCardId ?? null,
    phase: 'playing',
    round: 1,
    roundWinner: null,
    matchWinner: null,
    targetScore: config.targetScore ?? 0,
    stackDraw: config.stackDraw ?? false,
    lastRoundPoints: 0,
    turn: 0,
    log: [],
  };
}

const newRng = () => mulberry32(7);

/* ============================== 一副牌 ============================== */

describe('一副 108 张', () => {
  it('总数与每种牌的张数都符合 TARGET.md 的表', () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((card) => card.id)).size).toBe(108);

    for (const color of COLORS) {
      const ofColor = deck.filter((card) => card.color === color);
      expect(ofColor).toHaveLength(25);
      expect(ofColor.filter((card) => card.kind === 'number' && card.value === 0)).toHaveLength(1);
      for (let value = 1; value <= 9; value += 1) {
        expect(
          ofColor.filter((card) => card.kind === 'number' && card.value === value),
        ).toHaveLength(2);
      }
      expect(ofColor.filter((card) => card.kind === 'skip')).toHaveLength(2);
      expect(ofColor.filter((card) => card.kind === 'reverse')).toHaveLength(2);
      expect(ofColor.filter((card) => card.kind === 'draw2')).toHaveLength(2);
    }

    expect(deck.filter((card) => card.kind === 'wild')).toHaveLength(4);
    expect(deck.filter((card) => card.kind === 'wild4')).toHaveLength(4);
  });

  it('洗牌只是换顺序，牌一张不多一张不少', () => {
    const deck = buildDeck();
    const shuffled = shuffle(deck, mulberry32(2026));
    expect(shuffled).toHaveLength(108);
    expect(new Set(shuffled.map((card) => card.id)).size).toBe(108);
    expect(deck.map((card) => card.id).join()).toBe(buildDeck().map((card) => card.id).join());
  });

  it('计分：数字按面值，禁止 / 反转 / +2 各 20，变色 / +4 各 50', () => {
    expect(cardPoints(num('red', 0))).toBe(0);
    expect(cardPoints(num('blue', 8))).toBe(8);
    expect(cardPoints(act('skip', 'red'))).toBe(20);
    expect(cardPoints(act('reverse', 'green'))).toBe(20);
    expect(cardPoints(act('draw2', 'yellow'))).toBe(20);
    expect(cardPoints(wild())).toBe(50);
    expect(cardPoints(wild('wild4'))).toBe(50);
  });

  it('TARGET.md 里那手牌的分数是 131', () => {
    const others = [
      [num('red', 3), num('blue', 8)],
      [act('reverse', 'green'), num('yellow', 0), wild()],
      [wild('wild4')],
    ];
    expect(others.map(handPoints)).toEqual([11, 70, 50]);
    expect(others.reduce((sum, hand) => sum + handPoints(hand), 0)).toBe(131);
  });

  it('牌面读法', () => {
    expect(describeCard(num('red', 7))).toBe('红 7');
    expect(describeCard(act('skip', 'green'))).toBe('绿禁止');
    expect(describeCard(act('draw2', 'blue'))).toBe('蓝 +2');
    expect(describeCard(wild())).toBe('变色');
    expect(describeCard(wild('wild4'))).toBe('+4 变色');
  });
});

/* ============================== 开局与起牌 ============================== */

describe('发牌与起牌', () => {
  it('每人 7 张，剩下一张当起牌', () => {
    const state = createGame({ playerCount: 4, rng: mulberry32(1) });
    expect(state.players.map((player) => player.hand.length)).toEqual([
      HAND_SIZE,
      HAND_SIZE,
      HAND_SIZE,
      HAND_SIZE,
    ]);
    expect(state.discard).toHaveLength(1);
    expect(state.drawPile).toHaveLength(108 - 4 * HAND_SIZE - 1);
    expect(state.phase).toBe('playing');
  });

  it('2–8 人都能开，牌数守恒', () => {
    for (let count = 2; count <= 8; count += 1) {
      const state = createGame({ playerCount: count, rng: mulberry32(count) });
      const total =
        state.drawPile.length +
        state.discard.length +
        state.players.reduce((sum, player) => sum + player.hand.length, 0);
      expect(total).toBe(108);
    }
  });

  it('起牌翻到功能牌时按 TARGET.md 的表处理', () => {
    const seen = new Map<string, GameState>();

    // 换不同种子，凑齐五种起牌各见一次
    for (let seed = 1; seed <= 400 && seen.size < 5; seed += 1) {
      const state = createGame({ playerCount: 4, rng: mulberry32(seed) });
      const start = state.discard[0];
      expect(start.kind).not.toBe('wild4');
      if (!seen.has(start.kind)) seen.set(start.kind, state);
    }

    expect([...seen.keys()].sort()).toEqual(['draw2', 'number', 'reverse', 'skip', 'wild']);

    // 数字牌：正常开始，发牌人（座位 0）的下家先出
    const numbered = seen.get('number');
    expect(numbered?.current).toBe(1);

    // 禁止：第一家被跳过
    const skipped = seen.get('skip');
    expect(skipped?.current).toBe(2);
    expect(skipped?.players[1].hand).toHaveLength(HAND_SIZE);

    // 反转：方向反过来，发牌的人先出
    const reversed = seen.get('reverse');
    expect(reversed?.direction).toBe(-1);
    expect(reversed?.current).toBe(0);

    // +2：第一家摸两张并跳过
    const drawn = seen.get('draw2');
    expect(drawn?.current).toBe(2);
    expect(drawn?.players[1].hand).toHaveLength(HAND_SIZE + 2);

    // 变色：第一家出什么颜色都行
    const colored = seen.get('wild');
    expect(colored?.activeColor).toBeNull();
    expect(colored?.current).toBe(1);
  });

  it('起牌翻到变色时，第一家出任何颜色都算接得上', () => {
    const state = stateOf({
      hands: [[num('blue', 4)], [num('green', 2)]],
      top: wild(),
      activeColor: null,
    });
    expect(matchesTop(state, num('red', 9))).toBe(true);
    expect(matchesTop(state, act('skip', 'yellow'))).toBe(true);
  });
});

/* ============================== 接牌 ============================== */

describe('接牌：同色 / 同数字 / 同功能', () => {
  const play = (state: GameState, seat: number, card: Card, color?: CardColor) =>
    applyAction(state, { type: 'play', seat, cardId: card.id, color }, newRng());

  it('红 7 上可以出蓝 7，颜色跟着变成蓝', () => {
    const blue7 = num('blue', 7);
    const state = stateOf({
      hands: [[blue7, num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
    });
    const result = play(state, 0, blue7);
    expect(result.ok).toBe(true);
    expect(result.state.activeColor).toBe('blue');
    expect(result.state.current).toBe(1);
    expect(result.state.discard.at(-1)?.id).toBe(blue7.id);
  });

  it('红 7 上可以出红 +2（同色）', () => {
    const red2 = act('draw2', 'red');
    const state = stateOf({
      hands: [[red2, num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
      drawPile: [num('blue', 1), num('blue', 2)],
    });
    const result = play(state, 0, red2);
    expect(result.ok).toBe(true);
    expect(result.state.players[1].hand).toHaveLength(3);
    expect(result.state.current).toBe(0); // 两人局：对方摸完跳过，你再出一张
  });

  it('红 7 上不能出蓝 +2（颜色、数字、功能都不同）', () => {
    const blue2 = act('draw2', 'blue');
    const state = stateOf({
      hands: [[blue2, num('blue', 3)], [num('green', 2)]],
      top: num('red', 7),
    });
    expect(play(state, 0, blue2).ok).toBe(false);
  });

  it('红 +2 上可以出蓝 +2（同功能）', () => {
    const blue2 = act('draw2', 'blue');
    const state = stateOf({
      hands: [[blue2, num('blue', 1)], [num('green', 2)], [num('yellow', 5)]],
      top: act('draw2', 'red'),
      drawPile: [num('red', 1), num('red', 2)],
    });
    const result = play(state, 0, blue2);
    expect(result.ok).toBe(true);
    expect(result.state.players[1].hand).toHaveLength(3);
    expect(result.state.current).toBe(2);
  });

  it('禁止和反转不是一回事：蓝反转接不上红禁止', () => {
    const blueReverse = act('reverse', 'blue');
    const state = stateOf({
      hands: [[blueReverse, num('blue', 2)], [num('green', 2)]],
      top: act('skip', 'red'),
    });
    expect(play(state, 0, blueReverse).ok).toBe(false);
  });

  it('上家指定绿色后，红 5 出不了，变色可以', () => {
    const red5 = num('red', 5);
    const wildCard = wild();
    const state = stateOf({
      hands: [[red5, wildCard], [num('green', 2)]],
      top: wild(),
      activeColor: 'green',
    });
    expect(play(state, 0, red5).ok).toBe(false);
    expect(play(state, 0, wildCard, 'yellow').ok).toBe(true);
  });

  it('黄 4 上随时能出 +4 变色（本站没有质疑）', () => {
    const plus4 = wild('wild4');
    const state = stateOf({
      hands: [[plus4, num('yellow', 9)], [num('green', 2)]],
      top: num('yellow', 4),
      drawPile: [num('blue', 1), num('blue', 2), num('blue', 3), num('blue', 4)],
    });
    const result = play(state, 0, plus4, 'blue');
    expect(result.ok).toBe(true);
    expect(result.state.activeColor).toBe('blue');
    expect(result.state.players[1].hand).toHaveLength(5); // 摸 4 张
  });

  it('黑牌必须指定颜色', () => {
    const state = stateOf({
      hands: [[wild(), num('red', 1)], [num('green', 2)]],
      top: num('red', 4),
    });
    expect(play(state, 0, wild()).ok).toBe(false);
  });
});

/* ============================== 摸牌 ============================== */

describe('摸牌', () => {
  it('摸到能接的可以马上出；这一手只许出刚摸到的那张', () => {
    const drawn = num('red', 9);
    const other = num('blue', 2);
    const state = stateOf({
      hands: [[other, num('blue', 3)], [num('green', 4)]],
      top: num('red', 7),
      drawPile: [num('green', 5), drawn],
    });

    const first = applyAction(state, { type: 'draw', seat: 0 }, newRng());
    expect(first.ok).toBe(true);
    expect(first.state.drawnCardId).toBe(drawn.id);
    expect(first.state.current).toBe(0);
    expect(first.state.players[0].hand).toHaveLength(3);

    const blocked = applyAction(
      first.state,
      { type: 'play', seat: 0, cardId: other.id },
      newRng(),
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('刚摸到');

    const played = applyAction(
      first.state,
      { type: 'play', seat: 0, cardId: drawn.id },
      newRng(),
    );
    expect(played.ok).toBe(true);
  });

  it('摸到接不上的直接轮到下家', () => {
    const state = stateOf({
      hands: [[num('blue', 2)], [num('green', 4)]],
      top: num('red', 7),
      drawPile: [num('green', 6), num('blue', 5)],
    });
    const result = applyAction(state, { type: 'draw', seat: 0 }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.drawnCardId).toBeNull();
    expect(result.state.current).toBe(1);
  });

  it('手里有能出的牌，也可以选择先摸一张', () => {
    const state = stateOf({
      hands: [[num('red', 3)], [num('green', 4)]],
      top: num('red', 7),
      drawPile: [num('green', 6), num('blue', 5)],
    });
    expect(playableCards(state, 0)).toHaveLength(1);
    const result = applyAction(state, { type: 'draw', seat: 0 }, newRng());
    expect(result.ok).toBe(true);
  });

  it('摸完可以不出，交给下家', () => {
    const drawn = num('red', 9);
    const state = stateOf({
      hands: [[num('blue', 2)], [num('green', 4)]],
      top: num('red', 7),
      drawPile: [drawn],
    });
    const afterDraw = applyAction(state, { type: 'draw', seat: 0 }, newRng());
    const passed = applyAction(afterDraw.state, { type: 'pass', seat: 0 }, newRng());
    expect(passed.ok).toBe(true);
    expect(passed.state.current).toBe(1);
    expect(passed.state.players[0].hand).toHaveLength(2);
  });

  it('没摸牌不能跳过', () => {
    const state = stateOf({
      hands: [[num('blue', 2)], [num('green', 4)]],
      top: num('red', 7),
    });
    expect(applyAction(state, { type: 'pass', seat: 0 }, newRng()).ok).toBe(false);
  });

  it('牌堆摸完就把弃牌堆洗一洗（留下最上面那张）', () => {
    const top = num('red', 7);
    const state = stateOf({
      hands: [[num('blue', 2)], [num('green', 4)]],
      top,
      extraDiscard: [num('blue', 9), num('yellow', 1)],
      drawPile: [],
    });
    const result = applyAction(state, { type: 'draw', seat: 0 }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.discard).toHaveLength(1);
    expect(result.state.discard[0].id).toBe(top.id);
    expect(result.state.drawPile).toHaveLength(1);
    expect(result.state.players[0].hand).toHaveLength(2);
    expect(result.state.log.join()).toContain('洗');
  });
});

/* ============================== 功能牌 ============================== */

describe('五种功能牌', () => {
  it('禁止：下家跳过一轮', () => {
    const state = stateOf({
      hands: [[act('skip', 'red')], [num('green', 2)], [num('yellow', 5)]],
      top: num('red', 7),
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.current).toBe(2);
  });

  it('反转：三人以上方向倒过来，轮到上家', () => {
    const state = stateOf({
      hands: [[num('green', 1)], [act('reverse', 'red')], [num('yellow', 5)]],
      top: num('red', 7),
      current: 1,
    });
    const result = applyAction(state, { type: 'play', seat: 1, cardId: state.players[1].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.direction).toBe(-1);
    expect(result.state.current).toBe(0);
  });

  it('两人局反转＝禁止，还是自己接着出', () => {
    const state = stateOf({
      hands: [[act('reverse', 'red'), num('red', 2)], [num('green', 3)]],
      top: num('red', 7),
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.current).toBe(0);
    expect(result.state.players[1].hand).toHaveLength(1);
  });

  it('+2：下家摸两张并跳过', () => {
    const state = stateOf({
      hands: [[act('draw2', 'red')], [num('green', 2)], [num('yellow', 5)]],
      top: num('red', 7),
      drawPile: [num('blue', 1), num('blue', 2), num('blue', 3)],
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.players[1].hand).toHaveLength(3);
    expect(result.state.current).toBe(2);
  });

  it('+4 变色：指定颜色，下家摸四张并跳过', () => {
    const state = stateOf({
      hands: [[wild('wild4')], [num('green', 2)], [num('yellow', 5)]],
      top: num('red', 7),
      drawPile: [num('blue', 1), num('blue', 2), num('blue', 3), num('blue', 4), num('blue', 5)],
    });
    const result = applyAction(
      state,
      { type: 'play', seat: 0, cardId: state.players[0].hand[0].id, color: 'green' },
      newRng(),
    );
    expect(result.ok).toBe(true);
    expect(result.state.activeColor).toBe('green');
    expect(result.state.players[1].hand).toHaveLength(5);
    expect(result.state.current).toBe(2);
  });
});

/* ============================== 叠加开关 ============================== */

describe('叠加开关（默认关）', () => {
  it('关着的时候 +2 直接结算，不会累积', () => {
    const state = stateOf({
      hands: [[act('draw2', 'red')], [num('green', 2)], [num('yellow', 5)]],
      top: num('red', 7),
      drawPile: [num('blue', 1), num('blue', 2)],
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.pending).toBeNull();
    expect(result.state.players[1].hand).toHaveLength(1 + 2);
  });

  it('打开以后 +2 可以叠 +2，累计的张数由接不住的人一次摸完', () => {
    const state = stateOf({
      hands: [
        [act('draw2', 'red'), num('red', 1)],
        [act('draw2', 'blue'), num('blue', 1)],
        [num('yellow', 5)],
      ],
      top: num('red', 7),
      stackDraw: true,
      drawPile: [num('green', 1), num('green', 2), num('green', 3), num('green', 4), num('green', 5)],
    });

    const first = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(first.ok).toBe(true);
    expect(first.state.pending).toEqual({ kind: 'draw2', total: 2 });
    expect(first.state.current).toBe(1);

    const second = applyAction(
      first.state,
      { type: 'play', seat: 1, cardId: state.players[1].hand[0].id },
      newRng(),
    );
    expect(second.ok).toBe(true);
    expect(second.state.pending).toEqual({ kind: 'draw2', total: 4 });
    expect(second.state.current).toBe(2);

    const taken = applyAction(second.state, { type: 'draw', seat: 2 }, newRng());
    expect(taken.ok).toBe(true);
    expect(taken.state.pending).toBeNull();
    expect(taken.state.players[2].hand).toHaveLength(1 + 4);
    expect(taken.state.current).toBe(0);
  });

  it('只许同种叠：+2 上不能叠 +4，+4 上不能叠 +2', () => {
    const plus4 = wild('wild4');
    const plus2 = act('draw2', 'blue');
    const state = stateOf({
      hands: [[num('red', 1)], [plus4, plus2], [num('yellow', 5)]],
      top: num('red', 7),
      stackDraw: true,
      pending: { kind: 'draw2', total: 2 },
      current: 1,
    });
    expect(isPlayable(state, plus4)).toBe(false);
    expect(isPlayable(state, plus2)).toBe(true);
    expect(playableCards(state, 1)).toEqual([plus2]);
  });

  it('+4 可以叠 +4', () => {
    const plus4 = wild('wild4');
    const state = stateOf({
      hands: [[num('red', 1)], [plus4], [num('yellow', 5)]],
      top: num('red', 7),
      stackDraw: true,
      pending: { kind: 'wild4', total: 4 },
      current: 1,
    });
    expect(isPlayable(state, plus4)).toBe(true);
  });
});

/* ============================== 最后一张 ============================== */

describe('喊「最后一张」', () => {
  it('出到只剩一张没喊，就等着被抓', () => {
    const state = stateOf({
      hands: [
        [num('red', 3), num('red', 5)],
        [num('green', 2)],
      ],
      top: num('red', 7),
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.players[0].hand).toHaveLength(1);
    expect(result.state.players[0].vulnerable).toBe(true);
    expect(catchableSeats(result.state, 1)).toEqual([0]);
  });

  it('剩两张、轮到自己时先喊好，再出就安全', () => {
    const state = stateOf({
      hands: [
        [num('red', 3), num('red', 5)],
        [num('green', 2)],
      ],
      top: num('red', 7),
    });
    const called = applyAction(state, { type: 'callLast', seat: 0 }, newRng());
    expect(called.ok).toBe(true);
    const result = applyAction(
      called.state,
      { type: 'play', seat: 0, cardId: called.state.players[0].hand[0].id },
      newRng(),
    );
    expect(result.ok).toBe(true);
    expect(result.state.players[0].vulnerable).toBe(false);
  });

  it('手里还有三张时喊不了', () => {
    const state = stateOf({
      hands: [
        [num('red', 3), num('red', 5), num('red', 6)],
        [num('green', 2)],
      ],
      top: num('red', 7),
    });
    expect(applyAction(state, { type: 'callLast', seat: 0 }, newRng()).ok).toBe(false);
  });

  it('抓到了罚摸两张', () => {
    const state = stateOf({
      hands: [
        [num('red', 3)],
        [num('green', 2)],
      ],
      top: num('red', 7),
      vulnerable: [1],
      drawPile: [num('blue', 1), num('blue', 2), num('blue', 3)],
    });
    const result = applyAction(state, { type: 'catch', seat: 0, target: 1 }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.players[1].hand).toHaveLength(3);
    expect(result.state.players[1].vulnerable).toBe(false);
  });

  it('喊过了就抓不到，也不能抓自己', () => {
    const state = stateOf({
      hands: [[num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
    });
    expect(applyAction(state, { type: 'catch', seat: 0, target: 1 }, newRng()).ok).toBe(false);
    expect(applyAction(state, { type: 'catch', seat: 0, target: 0 }, newRng()).ok).toBe(false);
  });

  it('3 秒窗口过了自动罚摸两张；已经喊过就什么都不做', () => {
    expect(CALL_WINDOW_MS).toBe(3000);

    const vulnerable = stateOf({
      hands: [[num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
      vulnerable: [0],
      drawPile: [num('blue', 1), num('blue', 2)],
    });
    const penalized = applyAction(vulnerable, { type: 'unoTimeout', seat: 0 }, newRng());
    expect(penalized.ok).toBe(true);
    expect(penalized.state.players[0].hand).toHaveLength(3);

    const safe = stateOf({
      hands: [[num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
      called: [true, false],
    });
    const untouched = applyAction(safe, { type: 'unoTimeout', seat: 0 }, newRng());
    expect(untouched.ok).toBe(true);
    expect(untouched.state.players[0].hand).toHaveLength(1);
  });

  it('抓到以后再摸牌，就不算「只剩一张」了', () => {
    const state = stateOf({
      hands: [[num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
      vulnerable: [0],
      drawPile: [num('blue', 1), num('blue', 2)],
    });
    const caught = applyAction(state, { type: 'catch', seat: 1, target: 0 }, newRng());
    expect(caught.state.players[0].called).toBe(false);
    expect(caught.state.players[0].vulnerable).toBe(false);
  });
});

/* ============================== 结算 ============================== */

describe('计分', () => {
  it('TARGET.md 的 131 分例子', () => {
    const winnerCard = num('red', 6);
    const state = stateOf({
      hands: [
        [winnerCard],
        [num('red', 3), num('blue', 8)],
        [act('reverse', 'green'), num('yellow', 0), wild()],
        [wild('wild4')],
      ],
      top: num('red', 7),
    });

    const result = applyAction(state, { type: 'play', seat: 0, cardId: winnerCard.id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.phase).toBe('roundOver');
    expect(result.state.roundWinner).toBe(0);
    expect(result.state.lastRoundPoints).toBe(131);
    expect(result.state.players[0].score).toBe(131);
  });

  it('先到 500 分的整场：够了就结束', () => {
    const winnerCard = num('red', 6);
    const state = stateOf({
      hands: [
        [winnerCard],
        [num('red', 3), num('blue', 8)],
        [act('reverse', 'green'), num('yellow', 0), wild()],
        [wild('wild4')],
      ],
      top: num('red', 7),
      scores: [400, 0, 0, 0],
      targetScore: MATCH_TARGET,
    });

    const result = applyAction(state, { type: 'play', seat: 0, cardId: winnerCard.id }, newRng());
    expect(result.state.phase).toBe('matchOver');
    expect(result.state.matchWinner).toBe(0);
    expect(result.state.players[0].score).toBe(531);
  });

  it('用 +2 出完最后一张：下家照样先摸两张，再算分', () => {
    const state = stateOf({
      hands: [[act('draw2', 'red')], [num('green', 3)], [num('blue', 4)]],
      top: num('red', 7),
      drawPile: [num('red', 1), num('red', 2), num('red', 5)],
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng());
    expect(result.ok).toBe(true);
    expect(result.state.players[1].hand).toHaveLength(3); // 1 张手牌 + 罚摸 2 张
    expect(result.state.lastRoundPoints).toBe(3 + 5 + 2 + 4);
  });

  it('单局模式打完停在 roundOver，可以再来一局', () => {
    const winnerCard = num('red', 6);
    const state = stateOf({
      hands: [[winnerCard], [num('green', 2)]],
      top: num('red', 7),
    });
    const result = applyAction(state, { type: 'play', seat: 0, cardId: winnerCard.id }, newRng());
    expect(result.state.phase).toBe('roundOver');

    const next = applyAction(result.state, { type: 'nextRound' }, newRng());
    expect(next.ok).toBe(true);
    expect(next.state.round).toBe(2);
    expect(next.state.phase).toBe('playing');
    expect(next.state.players[0].score).toBe(2); // 累计分留着
  });
});

/* ============================== 权限 ============================== */

describe('座位与回合', () => {
  it('没轮到的人出不了牌，也不能摸牌', () => {
    const state = stateOf({
      hands: [[num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
      current: 1,
    });
    expect(
      applyAction(state, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng()).ok,
    ).toBe(false);
    expect(applyAction(state, { type: 'draw', seat: 0 }, newRng()).ok).toBe(false);
  });

  it('结算之后不能再出牌', () => {
    const state = stateOf({
      hands: [[num('red', 3)], [num('green', 2)]],
      top: num('red', 7),
    });
    const over: GameState = { ...state, phase: 'roundOver' };
    expect(
      applyAction(over, { type: 'play', seat: 0, cardId: state.players[0].hand[0].id }, newRng()).ok,
    ).toBe(false);
  });
});
