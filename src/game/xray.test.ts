import { describe, expect, it } from 'vitest';
import {
  attacks,
  captureOdds,
  Color,
  contributors,
  DEFAULT_CONFIG,
  fromFen,
  legalMoves,
  squareIndex as sq,
  validateConfig,
} from './engine';
import { pieceExposure } from './analysis';
import { createSession, parseSession, replay } from './session';

const config = { ...DEFAULT_CONFIG, xraySupport: true };
const attackFen = '2b4k/3p4/8/8/8/3R4/8/K2R4 w - - 0 1';
describe('friendly x-ray support', () => {
  it('counts doubled rooks for attack but never lets the rear rook move through the front one', () => {
    const position = fromFen(attackFen);
    const odds = captureOdds(
      position,
      { from: sq('d3'), to: sq('d7') },
      config,
    )!;
    expect(odds.attackers.map((p) => p.square)).toEqual([sq('d1'), sq('d3')]);
    expect(odds.probability).toBeCloseTo(2 / 3);
    expect(attacks(position, sq('d1'))).not.toContain(sq('d7'));
    expect(legalMoves(position, sq('d1')).some((m) => m.to === sq('d7'))).toBe(
      false,
    );
    expect(
      pieceExposure(position, sq('d7'), config)!.attackers.map((p) => p.square),
    ).toEqual([sq('d3')]);
  });
  it('counts doubled rooks for defense', () => {
    const position = fromFen('7k/3P3r/8/8/8/3R4/8/K2R4 b - - 0 1');
    const odds = captureOdds(
      position,
      { from: sq('h7'), to: sq('d7') },
      config,
    )!;
    expect(odds.defenders.map((p) => p.square)).toEqual([sq('d1'), sq('d3')]);
    expect(odds.probability).toBeCloseTo(1 / 3);
  });
  it('retains a bishop/queen battery and adds a pawn that also attacks the target', () => {
    const before = fromFen('3r3k/8/8/8/3R4/8/1Q6/B6K b - - 0 1');
    const after = fromFen('3r3k/8/8/8/3R4/2P5/1Q6/B6K b - - 0 1');
    const move = { from: sq('d8'), to: sq('d4') };
    expect(captureOdds(before, move, config)!.defense).toBe(2);
    expect(captureOdds(after, move, config)!.defense).toBe(3);
    expect(contributors(after, sq('d4'), Color.White, true)).toEqual([
      sq('a1'),
      sq('b2'),
      sq('c3'),
    ]);
  });
  it('does not add a pawn merely because it sits on a friendly sliding ray', () => {
    const position = fromFen('7k/8/8/8/3R4/8/1P6/B6K w - - 0 1');
    expect(contributors(position, sq('d4'), Color.White, true)).toEqual([
      sq('a1'),
    ]);
  });
  it('stops influence at an enemy blocker', () => {
    const position = fromFen('7k/b7/8/p7/8/R7/8/R6K w - - 0 1');
    expect(contributors(position, sq('a5'), Color.White, true)).toEqual([
      sq('a1'),
      sq('a3'),
    ]);
    expect(contributors(position, sq('a7'), Color.White, true)).toEqual([]);
  });
  it('keeps old records and the original blocker baseline reproducible', () => {
    const session = createSession(attackFen, 'legacy', DEFAULT_CONFIG);
    session.moves.push({ from: sq('d3'), to: sq('d7') });
    const old = structuredClone(session);
    delete old.config.xraySupport;
    delete old.config.selfDefense;
    expect(replay(parseSession(JSON.stringify(old)))).toEqual(replay(session));
    expect(replay(old).results[0].probability).toBe(0.5);
    const trial = { ...session, config };
    expect(replay(parseSession(JSON.stringify(trial)))).toEqual(replay(trial));
    expect(replay(trial).results[0].probability).toBeCloseTo(2 / 3);
    expect(() =>
      validateConfig({ ...config, xraySupport: 'yes' as unknown as boolean }),
    ).toThrow();
  });
});
