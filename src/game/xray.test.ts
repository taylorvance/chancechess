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

const config = {
  ...DEFAULT_CONFIG,
  attackMultiplier: 1,
  xraySupport: true,
  alpha: 0,
  selfBonus: 0,
};
const attackFen = '2b4k/3p4/8/8/8/3R4/8/K2R4 w - - 0 1';
describe('friendly x-ray support', () => {
  it('excludes the blocked white queen in the reported position, giving black 50%', () => {
    const position = fromFen(
      'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 4',
    );
    const odds = captureOdds(
      position,
      { from: sq('d8'), to: sq('d5') },
      { ...config, selfDefense: true },
    )!;
    expect(odds.defenders).toEqual([]);
    expect(odds.probability).toBe(0.5);
    expect(
      pieceExposure(position, sq('d5'), { ...config, selfDefense: true })!
        .highestChance,
    ).toBe(0.5);
  });
  it('counts only pawns that attack the capture square, even with x-ray support', () => {
    const browserRules = {
      ...DEFAULT_CONFIG,
      selfDefense: true,
      xraySupport: true,
    };
    const move = { from: sq('e4'), to: sq('d5') };
    const rearPawns = fromFen('7k/8/8/3q4/4P3/3P1P2/8/K7 w - - 0 1');
    const directSupport = fromFen('7k/8/8/3q4/2P1P3/3P1P2/8/K7 w - - 0 1');
    const rearOdds = captureOdds(rearPawns, move, browserRules)!;
    const supportedOdds = captureOdds(directSupport, move, browserRules)!;
    expect(rearOdds.attackers.map(({ square }) => square)).toEqual([sq('e4')]);
    expect(rearOdds.probability).toBeCloseTo(0.4);
    expect(supportedOdds.attackers.map(({ square }) => square)).toEqual([
      sq('c4'),
      sq('e4'),
    ]);
    expect(supportedOdds.probability).toBeCloseTo(7 / 14.5);
  });
  it('blocks every rear slider when a later piece breaks the support chain', () => {
    const position = fromFen('7k/3p4/8/3P4/8/3R4/8/K2R4 w - - 0 1');
    expect(contributors(position, sq('d7'), Color.White, true)).toEqual([]);
  });
  it('requires intervening sliders to match the target direction', () => {
    const fileBlocked = fromFen('7k/8/8/3p4/8/8/3B4/K2R4 w - - 0 1');
    expect(contributors(fileBlocked, sq('d5'), Color.White, true)).toEqual([]);
    const diagonalBlocked = fromFen('7k/8/8/8/3p4/8/1R6/B6K w - - 0 1');
    expect(contributors(diagonalBlocked, sq('d4'), Color.White, true)).toEqual(
      [],
    );
  });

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
  it('blocks the whole battery when an interposed pawn cannot attack the target', () => {
    const position = fromFen('7k/8/8/8/3R4/8/1P6/B6K w - - 0 1');
    expect(contributors(position, sq('d4'), Color.White, true)).toEqual([]);
  });
  it('stops influence at an enemy blocker', () => {
    const position = fromFen('7k/b7/8/p7/8/R7/8/R6K w - - 0 1');
    expect(contributors(position, sq('a5'), Color.White, true)).toEqual([
      sq('a1'),
      sq('a3'),
    ]);
    expect(contributors(position, sq('a7'), Color.White, true)).toEqual([]);
  });
  it('replays the selected x-ray setting with current rules', () => {
    const session = createSession(attackFen, 'xray-setting', config);
    session.moves.push({ from: sq('d3'), to: sq('d7') });
    expect(replay(parseSession(JSON.stringify(session)))).toEqual(
      replay(session),
    );
    expect(replay(session).results[0].probability).toBeCloseTo(2 / 3);
    const baseline = { ...session, config: { ...config, xraySupport: false } };
    expect(replay(baseline).results[0].probability).toBe(0.5);
    expect(() =>
      validateConfig({ ...config, xraySupport: 'yes' as unknown as boolean }),
    ).toThrow();
  });
});
