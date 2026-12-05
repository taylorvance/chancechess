import { describe, expect, it } from 'vitest';
import {
  captureOdds,
  DEFAULT_CONFIG,
  fromFen,
  legalMoves,
  squareIndex,
} from './engine';
import { SCENARIOS } from './scenarios';

const config = {
  ...DEFAULT_CONFIG,
  attackMultiplier: 1,
  selfDefense: true,
  xraySupport: true,
};
describe('authored playtests', () => {
  it('inspects every authored capture without changing position or RNG', () => {
    for (const scenario of SCENARIOS) {
      const position = fromFen(scenario.fen);
      const before = structuredClone(position);
      for (const move of scenario.probes) {
        expect(legalMoves(position)).toContainEqual(move);
        const odds = captureOdds(position, move, config)!;
        expect(odds.probability).toBeGreaterThan(0);
        expect(odds.probability).toBeLessThanOrEqual(1);
      }
      expect(position).toEqual(before);
    }
  });
  it('isolates target resistance with and without the self bonus', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'self-defense')!;
    const position = fromFen(scenario.fen);
    for (const selfBonus of [0, 0.5, 1]) {
      expect(
        captureOdds(position, scenario.probes[0], { ...config, selfBonus })!
          .probability,
      ).toBe(0.25);
      expect(
        captureOdds(position, scenario.probes[0], {
          ...config,
          selfBonus,
          selfDefense: false,
        })!.probability,
      ).toBe(1);
    }
  });
  it('rewards capturer commitment only while the self bonus is positive', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'commitment')!;
    const position = fromFen(scenario.fen);
    const odds = scenario.probes.map((move) =>
      captureOdds(position, move, config)!,
    );
    expect(odds[0].probability).toBeGreaterThan(odds[1].probability);
    expect(odds[1].probability).toBeGreaterThan(odds[2].probability);
    const noBonus = scenario.probes.map(
      (move) =>
        captureOdds(position, move, { ...config, selfBonus: 0 })!.probability,
    );
    expect(new Set(noBonus).size).toBe(1);
  });
  it('isolates x-ray defenders from legal capture geometry', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'battery')!;
    const position = fromFen(scenario.fen);
    const baseline = captureOdds(position, scenario.probes[0], {
      ...config,
      xraySupport: false,
    })!;
    const trial = captureOdds(position, scenario.probes[0], config)!;
    expect(baseline.defenders.map((p) => p.square)).toEqual([
      squareIndex('c3'),
    ]);
    expect(trial.defenders).toHaveLength(3);
    expect(trial.probability).toBeLessThan(baseline.probability);
  });
});
