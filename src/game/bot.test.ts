import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createBot } from '../../scripts/fairy-bot';
import { parsePgn } from './pgn';
import { replay } from './session';
import { botFen, botMove } from './bot';
import type { FairyBot } from './bot';
import {
  applyMove,
  DEFAULT_CONFIG,
  Kind,
  fromFen,
  legalMoves,
  squareIndex as sq,
  START_FEN,
} from './engine';

let bot: FairyBot;
beforeAll(() => {
  bot = createBot();
});
afterAll(() => bot.dispose());

describe('Fairy-Stockfish adapter', () => {
  it('serializes the actual board and rights without exposing random state', () => {
    const fen = 'r3k2r/1P6/8/3pP3/8/2N1B3/8/R2QK2R w KQkq d6';
    const position = fromFen(fen);
    expect(botFen(position)).toBe(fen + ' 0 1');
    expect(botFen({ ...position, randomState: 123, ply: 17 })).toBe(
      fen + ' 0 9',
    );
    expect(botFen(fromFen(START_FEN))).toBe(START_FEN);
  });

  it.each([
    ['7k/8/8/8/8/8/8/K6R w - -', ['h1h8']],
    ['8/8/8/8/8/8/4k3/4K3 w - -', ['e1e2']],
    ['r7/8/8/8/8/8/8/K6k w - -', ['a1b1', 'a1b2']],
  ])('plays legally with capturable kings in %s', async (fen, expected) => {
    const position = fromFen(fen);
    const before = structuredClone(position);
    const move = await bot.chooseMove(position);
    expect(move).not.toBeNull();
    expect(expected).toContain(botMove(move!));
    expect(position).toEqual(before);
  });

  it('avoids a capture whose miss leaves its king exposed under the active odds', async () => {
    const position = fromFen('7k/8/8/2p5/3Q4/8/8/K7 b - - 0 1');
    const before = structuredClone(position);
    const standard = {
      ...DEFAULT_CONFIG,
      selfDefense: true,
      xraySupport: true,
    };
    const risky = await bot.chooseMove(position, standard);
    expect(risky?.from).toBe(sq('h8'));
    const certain = await bot.chooseMove(position, {
      ...standard,
      selfDefense: false,
    });
    expect(certain).toEqual({ from: sq('c5'), to: sq('d4') });
    expect(position).toEqual(before);
  });

  it('prefers a safer attacker when the likely reply makes the suggested trade costly', async () => {
    const position = fromFen(
      'rnb1kb1N/1p1P2p1/1pp1q2p/8/2Q1p3/6P1/PPPP1P1P/R1B1KB1R b KQ - 0 15',
    );
    const config = { ...DEFAULT_CONFIG, selfDefense: true, xraySupport: true };
    const fresh = createBot();
    try {
      const move = await fresh.chooseMove(position, config);
      expect(move).toEqual({ from: sq('e6'), to: sq('d7') });
    } finally {
      fresh.dispose();
    }
  });

  it.each([3, 5])(
    'defends against Qxf7 after ply %i of the queen trap',
    async (ply) => {
      const game = parsePgn(`[Variant "Chance Chess"]
[Seed "vibe-1"]

1. e4 e5 2. Qf3 Nc6 3. Qxf7~ d6 4. Qxf7 Kxf7~ 5. Qxe8 1-0`);
      const { position } = replay(game, ply);
      const fresh = createBot();
      try {
        await fresh.chooseMove(replay(game, 1).position, game.config);
        const defense = await fresh.chooseMove(position, game.config);
        const next = applyMove(position, defense!, game.config).position;
        const raid = legalMoves(next).find((move) => botMove(move) === 'f3f7');
        if (!raid) return;
        const hit = applyMove(next, raid, game.config, true).position;
        const reply = await fresh.chooseMove(hit, game.config);
        const escape = applyMove(hit, reply!, game.config);
        expect(escape.result.captured).toBeNull();
        expect(
          legalMoves(escape.position).some(
            (move) => escape.position.board[move.to]?.kind === Kind.King,
          ),
        ).toBe(false);
      } finally {
        fresh.dispose();
      }
    },
  );

  it('maps engine promotion choices to local moves', async () => {
    const position = fromFen('7k/P7/8/8/8/8/8/K7 w - -');
    const move = await bot.chooseMove(position);
    expect(legalMoves(position)).toContainEqual(move);
    expect(botMove(move!)).toMatch(/^a7a8[qrbn]$/);
  });

  it('replans from the actual board after a miss without advancing capture randomness', async () => {
    const position = fromFen('7k/8/8/8/8/8/8/K6R w - -');
    const config = {
      ...DEFAULT_CONFIG,
      selfDefense: true,
      attackMultiplier: 0.01,
    };
    const missed = applyMove(
      position,
      { from: sq('h1'), to: sq('h8') },
      config,
    );
    expect(missed.result.success).toBe(false);
    const before = structuredClone(missed.position);
    const move = await bot.chooseMove(missed.position);
    expect(legalMoves(missed.position)).toContainEqual(move);
    expect(missed.position).toEqual(before);
  });

  it('returns null after a king capture', async () => {
    const position = fromFen('7k/8/8/8/8/8/8/K6R w - -');
    const won = applyMove(position, { from: sq('h1'), to: sq('h8') }).position;
    expect(await bot.chooseMove(won)).toBeNull();
  });

  it('rejects a pending search when disposed', async () => {
    const other = createBot();
    const pending = other.chooseMove(fromFen(START_FEN));
    other.dispose();
    await expect(pending).rejects.toThrow('Bot stopped');
  });
});
