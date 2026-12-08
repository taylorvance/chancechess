import { describe, expect, it } from 'vitest';
import { Kind, START_FEN, squareIndex } from './engine';
import { DEFAULT_PLAY_CONFIG } from './persistence';
import { formatPgn, parsePgn } from './pgn';
import { createSession, replay } from './session';

describe('Chance Chess PGN', () => {
  it('uses fixed defaults and elides the standard starting position', () => {
    const session = createSession(
      START_FEN,
      'a "quoted" \\ seed\n',
      DEFAULT_PLAY_CONFIG,
    );
    session.moves.push({ from: squareIndex('e2'), to: squareIndex('e4') });
    const pgn = formatPgn(session);
    expect(pgn).toContain('\n\n1. e4 *');
    expect(pgn).not.toContain('[FEN');
    expect(parsePgn(pgn)).toEqual(session);
  });

  it('reconstructs a miss, its roll, and the next random state', () => {
    const session = createSession(
      '7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1',
      'vibe-1',
      DEFAULT_PLAY_CONFIG,
    );
    session.moves.push({ from: squareIndex('d4'), to: squareIndex('c5') });
    const pgn = formatPgn(session);
    expect(pgn).toContain('1. Qxc5~ *');
    expect(replay(parsePgn(pgn))).toEqual(replay(session));
    expect(() => parsePgn(pgn.replace('~', ''))).toThrow(
      /Qxc5.*replayed as a miss/,
    );
    expect(() => parsePgn(pgn.replace('Qxc5~', 'Qa8'))).toThrow(
      /Qa8.*illegal/i,
    );
  });

  it.each([
    [
      'castling',
      '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
      'e1',
      'g1',
      'O-O',
      undefined,
    ],
    [
      'en passant',
      '7k/8/8/3pP3/8/8/8/K7 w - d6 0 1',
      'e5',
      'd6',
      'exd6',
      undefined,
    ],
    [
      'underpromotion',
      '7k/P7/8/8/8/8/8/K7 w - - 0 1',
      'a7',
      'a8',
      'a8=N',
      Kind.Knight,
    ],
    [
      'disambiguation',
      '7k/8/8/8/8/8/8/KN3N2 w - - 0 1',
      'b1',
      'd2',
      'Nbd2',
      undefined,
    ],
  ] as const)('round-trips %s', (_, fen, from, to, notation, promotion) => {
    const session = createSession(fen, 'variant', {
      ...DEFAULT_PLAY_CONFIG,
      selfDefense: false,
    });
    session.moves.push({
      from: squareIndex(from),
      to: squareIndex(to),
      ...(promotion && { promotion }),
    });
    const pgn = formatPgn(session);
    expect(pgn).toContain(`1. ${notation} *`);
    expect(parsePgn(pgn)).toEqual(session);
  });

  it('round-trips custom rules, a black start, and king capture', () => {
    const session = createSession('8/8/8/8/8/q7/8/K6k b - - 0 17', 'black', {
      ...DEFAULT_PLAY_CONFIG,
      selfDefense: false,
      selfBonus: 0,
      xraySupport: false,
    });
    session.moves.push({ from: squareIndex('a3'), to: squareIndex('a1') });
    const pgn = formatPgn(session);
    expect(pgn).toContain('17... Qxa1 0-1');
    expect(parsePgn(pgn)).toEqual(session);
    expect(() => parsePgn(pgn.replace('0-1', '*'))).toThrow(/result/i);
  });
});
