import { describe, expect, it } from 'vitest';
import { pieceExposure } from './analysis';
import { DEFAULT_CONFIG, fromFen, squareIndex as sq } from './engine';

describe('piece exposure', () => {
  const fen = '7k/8/8/2p2n2/q2Q4/2P5/8/K2R4 w - - 0 1';
  it('shows capturer-dependent odds even when it is the target side’s turn', () => {
    const position = fromFen(fen);
    const before = structuredClone(position);
    const summary = pieceExposure(position, sq('d4'), {
      ...DEFAULT_CONFIG,
      attackMultiplier: 1,
    })!;
    expect(summary.attackers.map((p) => p.square)).toEqual([
      sq('a4'),
      sq('f5'),
      sq('c5'),
    ]);
    expect(summary.attackers.map((p) => p.probability)).toEqual([
      (7.5 + Math.sqrt(3) + 1) / (7.5 + Math.sqrt(3) + 2 + Math.sqrt(5)),
      (4 + 2.5 * Math.sqrt(3)) / (5 + 2.5 * Math.sqrt(3) + Math.sqrt(5)),
      (5.5 + Math.sqrt(3)) / (6.5 + Math.sqrt(3) + Math.sqrt(5)),
    ]);
    expect(summary.defenders.map((p) => p.square)).toEqual([
      sq('d1'),
      sq('c3'),
    ]);
    expect(summary.highestChance).toBe(summary.attackers[0].probability);
    const queen = summary.attackers[0];
    expect(queen.strength).toBe(7.5);
    expect(queen.supporters.map((p) => p.square)).toEqual([sq('c5'), sq('f5')]);
    expect(
      queen.strength + queen.supporters.reduce((sum, p) => sum + p.strength, 0),
    ).toBeCloseTo(queen.attack);
    expect(position).toEqual(before);
  });
  it('removes capturer dependence when the bonus is zero', () => {
    const summary = pieceExposure(fromFen(fen), sq('d4'), {
      ...DEFAULT_CONFIG,
      selfBonus: 0,
    })!;
    expect(new Set(summary.attackers.map((p) => p.probability)).size).toBe(1);
    expect(summary.defenders.reduce((n, p) => n + p.strength, 0)).toBeCloseTo(
      Math.sqrt(5) + 1,
    );
  });
  it('does not give an undefended queen self-defense against a pawn', () => {
    const position = fromFen('7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1');
    const summary = pieceExposure(position, sq('d4'), DEFAULT_CONFIG)!;
    expect(summary.defenders).toEqual([]);
    expect(summary.attackers).toHaveLength(1);
    expect(summary.highestChance).toBe(1);
  });
  it('distinguishes no current capture from a universal safety percentage', () => {
    const summary = pieceExposure(
      fromFen('7k/8/8/8/3Q4/8/8/K7 w - - 0 1'),
      sq('d4'),
      DEFAULT_CONFIG,
    )!;
    expect(summary.highestChance).toBeNull();
    expect(summary.attackers).toEqual([]);
    expect(pieceExposure(fromFen(fen), sq('e4'), DEFAULT_CONFIG)).toBeNull();
  });
  it('includes en passant only for the side that currently has the right', () => {
    const available = fromFen('7k/8/8/8/3Pp3/8/8/K7 b - d3 0 1');
    const summary = pieceExposure(available, sq('d4'), DEFAULT_CONFIG)!;
    expect(summary.attackers[0].square).toBe(sq('e4'));
    expect(summary.attackers[0].destination).toBe(sq('d3'));
    const expired = { ...available, turn: 'white' as const };
    expect(pieceExposure(expired, sq('d4'), DEFAULT_CONFIG)!.attackers).toEqual(
      [],
    );
  });
  it('keeps interception defenders separate from defenders of the pawn square', () => {
    const position = fromFen('7k/2p5/2p5/3pP3/8/8/8/K2R4 w - d6 0 1');
    const summary = pieceExposure(position, sq('d5'), {
      ...DEFAULT_CONFIG,
      selfDefense: true,
      xraySupport: true,
    })!;
    expect(summary.defenders.map((p) => p.square)).toEqual([sq('c6')]);
    const interception = summary.attackers.find((p) => p.square === sq('e5'))!;
    expect(interception.defenders.map((p) => p.square)).toEqual([sq('c7')]);
    expect(interception.supporters).toEqual([]);
    expect(interception.defense).toBe(3.5);
    expect(summary.selfDefense?.square).toBe(sq('d5'));
  });
  it('does not count four promotion choices as four attackers', () => {
    const summary = pieceExposure(
      fromFen('7k/8/8/8/8/8/p7/1R5K w - - 0 1'),
      sq('b1'),
      DEFAULT_CONFIG,
    )!;
    expect(summary.attackers).toHaveLength(1);
  });
  it('respects blockers and continues to count pinned attacks', () => {
    const blocked = pieceExposure(
      fromFen('7k/8/8/q1pQ4/8/8/8/K7 w - - 0 1'),
      sq('d5'),
      DEFAULT_CONFIG,
    )!;
    expect(blocked.attackers).toEqual([]);
    const pinned = pieceExposure(
      fromFen('k7/8/8/p7/1Q6/8/8/R6K w - - 0 1'),
      sq('b4'),
      DEFAULT_CONFIG,
    )!;
    expect(pinned.attackers.map((p) => p.square)).toEqual([sq('a5')]);
  });
});
