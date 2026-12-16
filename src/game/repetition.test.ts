import { describe, expect, it } from 'vitest';
import {
  canClaimDraw,
  Draw,
  legalMoves,
  squareIndex,
  START_FEN,
} from './engine';
import { formatPgn, parsePgn } from './pgn';
import { createSession, parseSession, replay } from './session';

const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

function moves(coordinates: string[]) {
  return coordinates.map((move) => ({
    from: squareIndex(move.slice(0, 2)),
    to: squareIndex(move.slice(2)),
  }));
}

describe('repetition draws', () => {
  it('claims the third occurrence and preserves the result in PGN and JSON', () => {
    const session = createSession(START_FEN, 'repeat');
    session.moves = moves([...shuffle, ...shuffle]);
    expect(canClaimDraw(replay(session, 4).position)).toBe(false);
    expect(canClaimDraw(replay(session).position)).toBe(true);
    const claimed = { ...session, drawClaimed: true } as const;
    const position = replay(claimed).position;
    expect(position.draw).toBe(Draw.ClaimedRepetition);
    expect(legalMoves(position)).toEqual([]);
    expect(replay(claimed, 7).position.draw).toBeNull();
    expect(parsePgn(formatPgn(claimed))).toEqual(claimed);
    expect(parseSession(JSON.stringify(claimed))).toEqual(claimed);
    expect(() =>
      parsePgn(formatPgn({ ...session, moves: [] }).replace('*', '1/2-1/2')),
    ).toThrow(/PGN result/);
    expect(() =>
      parseSession(JSON.stringify({ ...claimed, moves: [] })),
    ).toThrow(/Threefold/);
  });

  it('ends the game at five occurrences', () => {
    const session = createSession(START_FEN, 'repeat');
    session.moves = moves([...shuffle, ...shuffle, ...shuffle, ...shuffle]);
    expect(replay(session, 15).position.draw).toBeNull();
    expect(replay(session).position.draw).toBe(Draw.AutomaticRepetition);
    expect(parsePgn(formatPgn(session))).toEqual(session);
    session.moves.push(...moves(['g1f3']));
    expect(() => replay(session)).toThrow('Illegal move.');
  });

  it('adds no occurrences for misses by either side', () => {
    const session = createSession('8/8/8/8/8/8/4k3/4K3 w - - 0 1', 'repeat');
    session.moves = Array.from({ length: 12 }, (_, index) => ({
      ...moves([index % 2 ? 'e2e1' : 'e1e2'])[0],
      recordedCapture: false,
    }));
    const { position } = replay(session);
    expect(canClaimDraw(position)).toBe(false);
    expect(position.draw).toBeNull();
  });

  it('keeps positions with different castling rights distinct', () => {
    const session = createSession('4k1n1/8/8/8/8/8/8/4K2R w K - 0 1', 'repeat');
    const loop = ['h1h2', 'g8f6', 'h2h1', 'f6g8'];
    session.moves = moves([...loop, ...loop, ...loop]);
    expect(canClaimDraw(replay(session, 8).position)).toBe(false);
    expect(canClaimDraw(replay(session).position)).toBe(true);
  });

  it.each([
    ['available', '3pP3', false],
    ['unavailable', '3p4', true],
  ])('compares only %s en passant rights', (_, pawns, claimable) => {
    const session = createSession(
      `4k1n1/8/8/${pawns}/8/8/8/4K1N1 w - d6 0 1`,
      'repeat',
    );
    session.moves = moves([...shuffle, ...shuffle]);
    expect(canClaimDraw(replay(session).position)).toBe(claimable);
  });
});
