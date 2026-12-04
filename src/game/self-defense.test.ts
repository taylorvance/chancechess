import { describe, expect, it } from 'vitest';
import {
  captureOdds,
  DEFAULT_CONFIG,
  fromFen,
  Kind,
  Model,
  squareIndex as sq,
  validateConfig,
} from './engine';
import { pieceExposure } from './analysis';
import { createSession, parseSession, replay } from './session';

const fen = '7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1';
const trial = { ...DEFAULT_CONFIG, selfDefense: true };
describe('target self-defense trial', () => {
  it('gives an unsupported queen 3 defense against a lone pawn in all three models', () => {
    for (const model of Object.values(Model)) {
      const position = { ...fromFen(fen), turn: 'black' as const };
      const odds = captureOdds(
        position,
        { from: sq('c5'), to: sq('d4') },
        { ...trial, model },
      )!;
      expect(odds.selfDefense).toEqual({
        square: sq('d4'),
        piece: { color: 'white', kind: Kind.Queen },
        strength: 3,
      });
      expect(odds.defenders).toEqual([]);
      expect(odds.defense).toBe(3);
      expect(odds.probability).toBe(0.25);
    }
  });
  it('lets a queen attack a lone pawn at 75% in capturer-strength mode', () => {
    const odds = captureOdds(
      fromFen(fen),
      { from: sq('d4'), to: sq('c5') },
      { ...trial, model: Model.Capturer },
    )!;
    expect(odds.attack).toBe(3);
    expect(odds.selfDefense?.strength).toBe(1);
    expect(odds.probability).toBe(0.75);
  });
  it('adds target strength once, alongside external defenders', () => {
    const position = {
      ...fromFen('7k/8/8/2p5/3Q4/2P5/8/K7 w - - 0 1'),
      turn: 'black' as const,
    };
    const odds = captureOdds(
      position,
      { from: sq('c5'), to: sq('d4') },
      trial,
    )!;
    expect(odds.defenders.map((p) => p.square)).toEqual([sq('c3')]);
    expect(odds.defense).toBe(4);
    expect(odds.probability).toBe(0.2);
  });
  it('uses alpha and the provisional king value for self-defense', () => {
    const position = { ...fromFen(fen), turn: 'black' as const };
    expect(
      captureOdds(
        position,
        { from: sq('c5'), to: sq('d4') },
        { ...trial, alpha: 0 },
      )!.probability,
    ).toBe(0.5);
    const kings = fromFen('8/8/8/8/8/8/1k6/K7 w - - 0 1');
    expect(
      captureOdds(
        kings,
        { from: sq('a1'), to: sq('b2') },
        { ...trial, kingValue: 4 },
      )!.selfDefense?.strength,
    ).toBe(2);
  });
  it('uses the captured pawn for en passant self-defense', () => {
    const position = fromFen('7k/8/8/3pP3/8/8/8/K7 w - d6 0 1');
    const odds = captureOdds(
      position,
      { from: sq('e5'), to: sq('d6') },
      trial,
    )!;
    expect(odds.selfDefense?.square).toBe(sq('d5'));
    expect(odds.probability).toBe(0.5);
  });
  it('shows the same self-defense in selected-piece exposure', () => {
    const exposure = pieceExposure(fromFen(fen), sq('d4'), trial)!;
    expect(exposure.selfDefense?.strength).toBe(3);
    expect(exposure.defenders).toEqual([]);
    expect(exposure.highestChance).toBe(0.25);
  });
  it('replays legacy records without self-defense exactly as before', () => {
    const baseline = createSession(fen, 'legacy-seed', {
      ...DEFAULT_CONFIG,
      model: Model.Capturer,
    });
    baseline.moves.push({ from: sq('d4'), to: sq('c5') });
    const legacy = structuredClone(baseline);
    delete legacy.config.selfDefense;
    expect(replay(parseSession(JSON.stringify(legacy)))).toEqual(
      replay(baseline),
    );
    expect(replay(legacy).results[0].probability).toBe(1);
  });
  it('retains the flag and identical rolls in new records', () => {
    const session = createSession(fen, 'trial-seed', {
      ...trial,
      model: Model.Capturer,
    });
    session.moves.push({ from: sq('d4'), to: sq('c5') });
    expect(replay(parseSession(JSON.stringify(session)))).toEqual(
      replay(session),
    );
    expect(replay(session).results[0].probability).toBe(0.75);
    expect(() =>
      validateConfig({ ...trial, selfDefense: 'yes' as unknown as boolean }),
    ).toThrow();
  });
});
