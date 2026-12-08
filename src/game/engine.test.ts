import { describe, expect, it } from 'vitest';
import {
  applyMove,
  attacks,
  captureOdds,
  Color,
  DEFAULT_CONFIG,
  fromFen,
  Kind,
  legalMoves,
  moveNotation,
  opposite,
  PROMOTIONS,
  randomStep,
  seedNumber,
  squareIndex as sq,
  START_FEN,
} from './engine';
import type { Config, Move, Position } from './engine';
import { SCENARIOS } from './scenarios';
import { createSession, parseSession, replay } from './session';

const move = (from: string, to: string, promotion?: Kind): Move => ({
  from: sq(from),
  to: sq(to),
  ...(promotion ? { promotion } : {}),
});
const config = (overrides: Partial<Config> = {}): Config => ({
  ...DEFAULT_CONFIG,
  attackMultiplier: 1,
  selfBonus: 0,
  ...overrides,
});
function withRoll(
  position: Position,
  success: boolean,
  probability: number,
): Position {
  let state = 0;
  while (randomStep(state).value < probability !== success) state++;
  return { ...position, randomState: state };
}
describe('movement and influence', () => {
  it('starts with the standard 20 moves and permits no friendly captures', () => {
    const position = fromFen(START_FEN);
    expect(legalMoves(position)).toHaveLength(20);
    expect(
      legalMoves(position).every(
        (m) => position.board[m.to]?.color !== Color.White,
      ),
    ).toBe(true);
  });
  it('stops rays at friendly blockers while defending their square', () => {
    const position = fromFen('7k/8/8/8/3P4/8/8/K2R4 w - - 0 1');
    expect(attacks(position, sq('d1'))).toContain(sq('d4'));
    expect(attacks(position, sq('d1'))).not.toContain(sq('d5'));
    expect(legalMoves(position, sq('d1'))).not.toContainEqual(move('d1', 'd4'));
  });
  it('knights jump; pawns influence diagonals rather than forward squares', () => {
    const position = fromFen(START_FEN);
    expect(attacks(position, sq('b1'))).toContain(sq('c3'));
    expect(attacks(position, sq('e2'))).toEqual([sq('d3'), sq('f3')]);
  });
  it('allows adjacent kings and captures a king without check logic', () => {
    const position = fromFen('8/8/8/8/8/8/1k6/K7 w - - 0 1');
    const transition = applyMove(position, move('a1', 'b2'));
    expect(transition.result.probability).toBe(1);
    expect(transition.position.winner).toBe(Color.White);
    expect(legalMoves(transition.position)).toEqual([]);
  });
  it('counts pinned pieces as contributors', () => {
    const position = fromFen('k3r3/8/8/8/3p4/4P3/8/4K3 w - - 0 1');
    expect(attacks(position, sq('e3'))).toContain(sq('d4'));
    expect(legalMoves(position, sq('e3'))).toContainEqual(move('e3', 'd4'));
  });
  it('rejects illegal moves without mutating the input', () => {
    const position = fromFen(START_FEN);
    const before = structuredClone(position);
    expect(() => applyMove(position, move('e2', 'e5'))).toThrow('Illegal move');
    expect(position).toEqual(before);
  });
});
describe('capture probabilities', () => {
  const position = fromFen(SCENARIOS[1].fen);
  const capture = move('b3', 'd5');
  it('has three legal attackers in the commitment scenario', () => {
    expect(legalMoves(position).filter((m) => m.to === sq('d5'))).toHaveLength(
      3,
    );
  });
  it('can use equal weights by setting alpha and self bonus to zero', () => {
    const odds = captureOdds(position, capture, config({ alpha: 0 }))!;
    expect(odds.attack).toBe(3);
    expect(odds.defense).toBe(2);
    expect(odds.probability).toBeCloseTo(0.6);
    expect(odds.defenders.map((p) => p.square)).not.toContain(sq('d5'));
  });
  it('weights every supporting piece and defender with self bonus disabled', () => {
    const odds = captureOdds(position, capture, config())!;
    expect(odds.attack).toBeCloseTo(3 + Math.sqrt(5) + Math.sqrt(3));
    expect(odds.defense).toBe(2);
  });
  it('adds a strength-relative capturer bonus without boosting supporting pieces', () => {
    const base = captureOdds(position, capture, config())!;
    const boosted = captureOdds(position, capture, config({ selfBonus: 0.5 }))!;
    expect(boosted.attack).toBeCloseTo(base.attack + 0.5 * 3);
    expect(boosted.defense).toBe(base.defense);
    expect(boosted.attackers.reduce((n, p) => n + p.strength, 0)).toBeCloseTo(
      boosted.attack,
    );
    expect(boosted.probability).toBeCloseTo(
      boosted.attack / (boosted.attack + boosted.defense),
    );
    expect(
      captureOdds(position, capture, {
        ...config({ selfBonus: 0.5 }),
        selfBonus: 0,
      }),
    ).toEqual(base);
    const rook = captureOdds(
      position,
      SCENARIOS[1].probes[1],
      config({ selfBonus: 0.5 }),
    )!;
    expect(boosted.probability).toBeGreaterThan(rook.probability);
  });
  it.each([-1, 3, NaN, Infinity])(
    'rejects invalid self bonus %s',
    (selfBonus) => {
      expect(() =>
        createSession(START_FEN, 'bonus', { ...DEFAULT_CONFIG, selfBonus }),
      ).toThrow();
    },
  );
  it('applies the independent attack multiplier', () => {
    expect(
      captureOdds(position, capture, {
        ...DEFAULT_CONFIG,
        attackMultiplier: 2,
        alpha: 0,
        selfBonus: 0,
      })!.probability,
    ).toBeCloseTo(0.75);
  });
  it('gives an undefended target 100 percent without inherent armor', () => {
    const undefended = fromFen('7k/8/8/8/3q4/8/8/K2R4 w - - 0 1');
    expect(
      captureOdds(undefended, move('d1', 'd4'), DEFAULT_CONFIG)!.probability,
    ).toBe(1);
  });
  it('uses the configurable king attack value', () => {
    const kings = fromFen('8/8/8/8/8/2p5/1k6/K7 w - - 0 1');
    expect(
      captureOdds(kings, move('a1', 'b2'), {
        ...config(),
        kingValue: 9,
      })!.attack,
    ).toBe(3);
  });
  it.each([true, false])(
    'resolves a capture with success=%s and alternates turns',
    (success) => {
      const probability = captureOdds(
        position,
        capture,
        DEFAULT_CONFIG,
      )!.probability;
      const before = withRoll(position, success, probability);
      const copy = structuredClone(before);
      const { position: after, result } = applyMove(before, capture);
      expect(result.success).toBe(success);
      expect(after.turn).toBe(Color.Black);
      expect(after.ply).toBe(1);
      expect(before).toEqual(copy);
      if (success) {
        expect(after.board[sq('b3')]).toBeNull();
        expect(after.board[sq('d5')]?.kind).toBe(Kind.Queen);
      } else expect(after.board).toEqual(before.board);
    },
  );
});
describe('special moves', () => {
  it('castles through attacked squares and moves the rook', () => {
    const position = fromFen('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(legalMoves(position, sq('e1'))).toContainEqual(move('e1', 'g1'));
    const after = applyMove(position, move('e1', 'g1')).position;
    expect(after.board[sq('f1')]?.kind).toBe(Kind.Rook);
    expect(after.board[sq('h1')]).toBeNull();
    expect(after.castling).toBe('');
  });
  it('requires a clear castling path and the correct rook', () => {
    expect(
      legalMoves(fromFen('4k3/8/8/8/8/8/8/R3KB1R w KQ - 0 1'), sq('e1')),
    ).not.toContainEqual(move('e1', 'g1'));
    expect(
      legalMoves(fromFen('4k3/8/8/8/8/8/8/4K3 w KQ - 0 1'), sq('e1')),
    ).not.toContainEqual(move('e1', 'c1'));
  });
  it('removes castling rights after a rook moves or is captured', () => {
    const position = fromFen('r3k3/8/8/8/8/8/8/R3K2R w KQq - 0 1');
    const after = applyMove(position, move('a1', 'a8')).position;
    expect(after.castling).toBe('K');
  });
  it('leaves castling rights intact when an attack fails', () => {
    const position = fromFen('r3k3/1b6/8/8/8/8/8/R3K2R w KQq - 0 1');
    const odds = captureOdds(position, move('a1', 'a8'), DEFAULT_CONFIG)!;
    const after = applyMove(
      withRoll(position, false, odds.probability),
      move('a1', 'a8'),
    ).position;
    expect(after.castling).toBe(position.castling);
  });
  it('creates and expires en passant opportunities', () => {
    let position = fromFen(START_FEN);
    position = applyMove(position, move('e2', 'e4')).position;
    expect(position.enPassant).toBe(sq('e3'));
    position = applyMove(position, move('a7', 'a6')).position;
    expect(position.enPassant).toBeNull();
  });
  it.each([true, false])(
    'uses landing-square influence for en passant; success=%s',
    (success) => {
      const position = fromFen('7k/2p5/2p5/3pP3/8/8/8/K2R4 w - d6 0 1');
      const capture = move('e5', 'd6');
      const odds = captureOdds(position, capture, DEFAULT_CONFIG)!;
      expect(odds.target).toBe(sq('d5'));
      expect(odds.attack).toBe(2.5);
      expect(odds.defense).toBe(1);
      expect(odds.attackers.map((p) => p.square)).toContain(sq('e5'));
      const { position: after } = applyMove(
        withRoll(position, success, odds.probability),
        capture,
      );
      expect(after.enPassant).toBeNull();
      if (success) {
        expect(after.board[sq('d5')]).toBeNull();
        expect(after.board[sq('e5')]).toBeNull();
        expect(after.board[sq('d6')]?.kind).toBe(Kind.Pawn);
      } else expect(after.board).toEqual(position.board);
    },
  );
  it.each([
    ['7k/2p5/2p5/3pP3/8/8/8/K2R4 w - d6 0 1', 'e5', 'd6', 'd5', 'c7'],
    ['k2r4/8/8/8/3Pp3/2P5/2P5/7K b - d3 0 1', 'e4', 'd3', 'd4', 'c2'],
  ])(
    'uses interception support for either color: %s',
    (fen, from, to, target, defender) => {
      const position = fromFen(fen);
      const odds = captureOdds(position, move(from, to), {
        ...DEFAULT_CONFIG,
        selfDefense: true,
        xraySupport: true,
      })!;
      expect(odds.target).toBe(sq(target));
      expect(odds.attackers.map((p) => p.square)).toEqual([sq(from)]);
      expect(odds.defenders.map((p) => p.square)).toEqual([sq(defender)]);
      expect(odds.selfDefense?.square).toBe(sq(target));
      expect(odds.attack).toBe(2.5);
      expect(odds.defense).toBe(3.5);
      expect(odds.probability).toBeCloseTo(5 / 8.5);
    },
  );
  it('counts support attacking the en passant landing square', () => {
    const position = fromFen('7k/8/8/3pP3/2P5/8/8/K7 w - d6 0 1');
    const unsupported = captureOdds(
      position,
      move('e5', 'd6'),
      DEFAULT_CONFIG,
    )!;
    position.board[sq('c4')] = null;
    position.board[sq('c5')] = { kind: Kind.Pawn, color: Color.White };
    const supported = captureOdds(position, move('e5', 'd6'), DEFAULT_CONFIG)!;
    expect(unsupported.attackers.map((p) => p.square)).toEqual([sq('e5')]);
    expect(supported.attackers.map((p) => p.square)).toEqual([
      sq('c5'),
      sq('e5'),
    ]);
    expect(supported.attack).toBe(unsupported.attack + 1);
  });
  it('offers all four promotion choices and requires an explicit choice', () => {
    const position = fromFen('7k/P7/8/8/8/8/8/K7 w - - 0 1');
    expect(legalMoves(position, sq('a7')).map((m) => m.promotion)).toEqual(
      PROMOTIONS,
    );
    expect(() => applyMove(position, move('a7', 'a8'))).toThrow();
    expect(
      applyMove(position, move('a7', 'a8', Kind.Knight)).position.board[
        sq('a8')
      ]?.kind,
    ).toBe(Kind.Knight);
  });
  it('a failed promotion capture leaves the pawn unchanged', () => {
    const position = fromFen('1r5k/P1b5/8/8/8/8/8/K7 w - - 0 1');
    const capture = move('a7', 'b8', Kind.Queen);
    const odds = captureOdds(position, capture, DEFAULT_CONFIG)!;
    const after = applyMove(
      withRoll(position, false, odds.probability),
      capture,
    ).position;
    expect(after.board[sq('a7')]?.kind).toBe(Kind.Pawn);
  });
});
describe('algebraic move notation', () => {
  it.each([
    [START_FEN, 'e2', 'e4', undefined, 'e4'],
    ['7k/8/8/8/8/8/8/1N5K w - - 0 1', 'b1', 'c3', undefined, 'Nc3'],
    ['7k/8/8/3p4/4P3/8/8/K7 w - - 0 1', 'e4', 'd5', undefined, 'exd5'],
    ['7k/8/8/3pP3/8/8/8/K7 w - d6 0 1', 'e5', 'd6', undefined, 'exd6'],
    ['7k/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1', 'g1', undefined, 'O-O'],
    ['7k/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1', 'c1', undefined, 'O-O-O'],
    ['7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7', 'a8', Kind.Knight, 'a8=N'],
    ['1r5k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7', 'b8', Kind.Queen, 'axb8=Q'],
    ['7k/8/8/8/8/8/8/1N3N1K w - - 0 1', 'b1', 'd2', undefined, 'Nbd2'],
    ['7k/8/8/8/8/R7/8/R6K w - - 0 1', 'a1', 'a2', undefined, 'R1a2'],
    ['7k/8/8/1N6/8/1N3N2/8/K7 w - - 0 1', 'b3', 'd4', undefined, 'Nb3d4'],
  ])('labels %s %s–%s as %s', (fen, from, to, promotion, label) => {
    expect(moveNotation(fromFen(fen), move(from, to, promotion))).toBe(label);
  });
  it('retains attempted notation when a capture fails', () => {
    const position = fromFen(SCENARIOS[1].fen);
    const capture = move('b3', 'd5');
    const odds = captureOdds(position, capture, DEFAULT_CONFIG)!;
    const result = applyMove(
      withRoll(position, false, odds.probability),
      capture,
    ).result;
    expect(result.success).toBe(false);
    expect(result.notation).toBe('Qxd5');
  });
});
describe('records and harness', () => {
  it('uses one current engine without rule-version metadata in records or positions', () => {
    const session = createSession(START_FEN, 'current-rules');
    expect(session).not.toHaveProperty('version');
    expect(replay(session).position).not.toHaveProperty('rulesVersion');
    expect(parseSession(JSON.stringify(session))).toEqual(session);
  });
  it('replays exports identically, including rolls and random state', () => {
    const session = createSession(SCENARIOS[1].fen, 'replay-test');
    session.moves.push(move('b3', 'd5'));
    const expected = replay(session);
    expect(replay(parseSession(JSON.stringify(session)))).toEqual(expected);
    expect(replay(session, 0).position).toEqual(
      fromFen(session.initialFen, session.seed),
    );
  });
  it('rejects malformed records, invalid settings, and illegal histories', () => {
    expect(() => parseSession('{}')).toThrow();
    expect(() =>
      createSession(START_FEN, 'x', { ...DEFAULT_CONFIG, attackMultiplier: 0 }),
    ).toThrow();
    const session = createSession(START_FEN, 'x');
    session.moves.push(move('e2', 'e5'));
    expect(() => parseSession(JSON.stringify(session))).toThrow();
  });
  it.each([
    '8/8/8/8/8/8/8/8 w - -',
    '8/8/8/8/8/8/8/K6k w - e3',
    '8/8/8/8/8/8/8/K6k w - d6',
    '8/8/8/8/8/8/8/K6k x - -',
  ])('rejects invalid initial FEN %s', (fen) => {
    expect(() => fromFen(fen)).toThrow();
  });
  it('plays valid reproducible games across scenarios and bonus settings', () => {
    for (const scenario of SCENARIOS)
      for (const selfBonus of [0, 0.5, 1]) {
        const session = createSession(
          scenario.fen,
          'smoke',
          config({ selfBonus }),
        );
        let position = replay(session).position,
          policy = seedNumber('policy');
        for (let i = 0; i < 30 && !position.winner; i++) {
          const moves = legalMoves(position);
          if (!moves.length) break;
          const random = randomStep(policy);
          policy = random.state;
          const move = moves[Math.floor(random.value * moves.length)];
          const beforeTurn = position.turn;
          session.moves.push(move);
          position = applyMove(position, move, session.config).position;
          expect(position.turn).toBe(opposite(beforeTurn));
          expect(
            position.board.filter((p) => p?.kind === Kind.King),
          ).toHaveLength(position.winner ? 1 : 2);
        }
        expect(replay(session).position).toEqual(position);
      }
  });
});
