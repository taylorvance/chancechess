import { describe, expect, it } from 'vitest';
import { chooseMove } from './bot';
import {
  applyMove,
  Color,
  DEFAULT_CONFIG,
  fromFen,
  Kind,
  moveOutcomes,
  seedNumber,
  squareIndex as sq,
} from './engine';

const config = { ...DEFAULT_CONFIG, selfDefense: true, xraySupport: true };
const move = (from: string, to: string) => ({ from: sq(from), to: sq(to) });
const policy = seedNumber('search-test');

describe('chance-aware bot', () => {
  it('escapes a king threat instead of gambling on a capture that may fail', () => {
    const position = fromFen('7k/8/8/8/8/rR6/8/K7 w - -');
    // With guaranteed captures Rxa3 saves the king and wins a rook.
    expect(chooseMove(position, DEFAULT_CONFIG, policy).move).toEqual(
      move('b3', 'a3'),
    );
    // With resistance, a miss leaves Black able to capture the king.
    const choice = chooseMove(position, config, policy).move!;
    expect(choice.from).toBe(sq('a1'));
    expect([sq('b1'), sq('b2')]).toContain(choice.to);
  });

  it('takes a winning king capture over material', () => {
    const position = fromFen('7k/8/8/8/8/8/7R/K6q w - -');
    expect(chooseMove(position, config, policy).move).toEqual(move('h2', 'h8'));
  });

  it('does not peek at future dice or mutate the position', () => {
    const position = fromFen('7k/8/8/8/8/rR6/8/K7 w - -');
    const before = structuredClone(position);
    const choice = chooseMove(position, config, policy);
    expect(
      chooseMove({ ...position, randomState: 987654321 }, config, policy),
    ).toEqual(choice);
    expect(chooseMove(position, config, policy)).toEqual(choice);
    expect(position).toEqual(before);
  });

  it('returns no move after a win or in an immobile position', () => {
    const position = fromFen('7k/8/8/8/8/8/8/K7 w - -');
    expect(
      chooseMove({ ...position, winner: Color.White }, config, policy).move,
    ).toBeNull();
    position.board = position.board.map((piece) =>
      piece?.color === Color.White ? null : piece,
    );
    expect(chooseMove(position, config, policy)).toEqual({
      move: null,
      policyState: policy,
    });
  });
});

describe('search outcomes share the live rules', () => {
  it.each([
    ['7k/8/8/8/8/8/p7/R3K3 w Q -', move('a1', 'a2')],
    ['7k/8/8/3pP3/8/8/8/K7 w - d6', move('e5', 'd6')],
    [
      'r6k/1P6/8/8/8/8/8/K7 w - -',
      { ...move('b7', 'a8'), promotion: Kind.Knight },
    ],
    ['7k/8/8/8/8/8/8/R3K2R w KQ -', move('e1', 'c1')],
    ['7k/8/8/8/8/8/8/K6R w - -', move('h1', 'h8')],
    ['7k/8/8/8/8/8/4P3/K7 w - -', move('e2', 'e4')],
  ])('matches sampled play for %s', (fen, candidate) => {
    const position = fromFen(fen);
    const before = structuredClone(position);
    const outcomes = moveOutcomes(position, candidate, config);
    expect(
      outcomes.reduce((sum, outcome) => sum + outcome.probability, 0),
    ).toBeCloseTo(1);
    const seen = new Set<boolean>();
    for (let seed = 0; seed < 100; seed++) {
      const live = applyMove(
        { ...position, randomState: seed },
        candidate,
        config,
      );
      seen.add(live.result.success);
      const branch = outcomes[live.result.success ? 0 : 1];
      expect(branch.position.randomState).toBe(position.randomState);
      expect({ ...live.position, randomState: position.randomState }).toEqual(
        branch.position,
      );
    }
    expect(seen.size).toBe(outcomes.length);
    expect(position).toEqual(before);
  });

  it('a failed attempt spends the turn, expires en passant, and preserves move rights', () => {
    const position = fromFen('7k/8/8/3pP3/8/8/8/R3K3 w Q d6');
    const failure = moveOutcomes(position, move('e5', 'd6'), config)[1]
      .position;
    expect(failure).toEqual({
      ...position,
      turn: Color.Black,
      ply: 1,
      enPassant: null,
    });
  });

  it('rejects illegal search moves', () => {
    const position = fromFen('7k/8/8/8/8/8/8/K7 w - -');
    expect(() => moveOutcomes(position, move('a1', 'a8'), config)).toThrow(
      'Illegal move',
    );
  });
});
