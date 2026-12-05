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
const trial = { ...DEFAULT_CONFIG, attackMultiplier: 1, selfDefense: true };
describe('target self-defense trial', () => {
  it('weights target resistance with the self bonus only in the fourth model', () => {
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
        strength: model === Model.Commitment ? 4.5 : 3,
      });
      expect(odds.defenders).toEqual([]);
      expect(odds.defense).toBe(model === Model.Commitment ? 4.5 : 3);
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
  it('replays the configurable self bonus deterministically', () => {
    const session = createSession(fen, 'bonus-seed', {
      ...trial,
      model: Model.Commitment,
      selfBonus: 0.7,
    });
    session.moves.push({ from: sq('d4'), to: sq('c5') });
    const imported = parseSession(JSON.stringify(session));
    expect(imported.config.selfBonus).toBe(0.7);
    expect(replay(imported)).toEqual(replay(session));
    expect(replay(imported).results[0].probability).toBeCloseTo(5.1 / 6.8);
  });
  it('boosts only the target, retaining weighted external defense and matching exposure', () => {
    const position = fromFen('7k/8/8/2p5/3Q4/2B5/8/K7 b - - 0 1');
    const config = { ...trial, model: Model.Commitment, selfBonus: 0.5 };
    const move = { from: sq('c5'), to: sq('d4') };
    const odds = captureOdds(position, move, config)!;
    expect(odds.attack).toBe(1.5);
    expect(odds.defenders[0].strength).toBeCloseTo(Math.sqrt(3));
    expect(odds.selfDefense?.strength).toBe(4.5);
    expect(odds.defense).toBeCloseTo(Math.sqrt(3) + 4.5);
    const exposure = pieceExposure(position, sq('d4'), config)!;
    expect(exposure.selfDefense).toEqual(odds.selfDefense);
    expect(exposure.defenders).toEqual(odds.defenders);
    expect(exposure.highestChance).toBe(odds.probability);
    const disabled = captureOdds(position, move, {
      ...config,
      selfDefense: false,
    })!;
    expect(disabled.selfDefense).toBeNull();
    expect(disabled.attack).toBe(1.5);
    expect(disabled.defense).toBeCloseTo(Math.sqrt(3));
    expect(captureOdds(position, move, { ...config, selfBonus: 0 })).toEqual(
      captureOdds(position, move, { ...config, model: Model.All }),
    );
  });
  it('uses the self bonus on the captured pawn for en passant', () => {
    const position = fromFen('7k/8/8/3pP3/8/8/8/K7 w - d6 0 1');
    const odds = captureOdds(
      position,
      { from: sq('e5'), to: sq('d6') },
      { ...trial, model: Model.Commitment },
    )!;
    expect(odds.attack).toBe(1.5);
    expect(odds.selfDefense?.square).toBe(sq('d5'));
    expect(odds.selfDefense?.strength).toBe(1.5);
    expect(odds.probability).toBe(0.5);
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
