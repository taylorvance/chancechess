import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  fromFen,
  legalMoves,
  Model,
  squareIndex,
} from './engine';
import { SCENARIOS } from './scenarios';
import { compareCapture } from './workbench';

const config = {
  ...DEFAULT_CONFIG,
  attackMultiplier: 1,
  selfDefense: true,
  xraySupport: true,
};
describe('authored playtests', () => {
  it('has legal captures for every authored probe across all models, without changing position or RNG', () => {
    for (const scenario of SCENARIOS) {
      const position = fromFen(scenario.fen);
      const before = structuredClone(position);
      for (const move of scenario.probes) {
        expect(legalMoves(position)).toContainEqual(move);
        for (const row of compareCapture(position, move, config)) {
          expect(row.odds).not.toBeNull();
          expect(row.odds.probability).toBeGreaterThan(0);
          expect(row.odds.probability).toBeLessThanOrEqual(1);
        }
      }
      expect(position).toEqual(before);
    }
  });
  it('isolates target resistance even under equal-strength contributions', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'self-defense')!;
    const position = fromFen(scenario.fen);
    for (const row of compareCapture(position, scenario.probes[0], config)) {
      expect(row.odds.probability).toBe(
        row.model === Model.Commitment ? 1 / 3 : 0.25,
      );
    }
    for (const row of compareCapture(position, scenario.probes[0], {
      ...config,
      selfDefense: false,
    })) {
      expect(row.odds.probability).toBe(1);
    }
  });
  it('separates capturer commitment from combined support', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'commitment')!;
    const position = fromFen(scenario.fen);
    const rows = scenario.probes.map((move) =>
      compareCapture(position, move, config),
    );
    expect(rows[0][0].odds.probability).toBe(rows[1][0].odds.probability);
    expect(rows[0][2].odds.probability).toBe(rows[1][2].odds.probability);
    expect(rows[0][1].odds.probability).toBeGreaterThan(
      rows[1][1].odds.probability,
    );
    expect(rows[1][1].odds.probability).toBeGreaterThan(
      rows[2][1].odds.probability,
    );
  });
  it('isolates x-ray defenders from legal capture geometry', () => {
    const scenario = SCENARIOS.find((s) => s.id === 'battery')!;
    const position = fromFen(scenario.fen);
    const baseline = compareCapture(position, scenario.probes[0], {
      ...config,
      xraySupport: false,
    });
    const trial = compareCapture(position, scenario.probes[0], config);
    expect(baseline[0].odds.defenders.map((p) => p.square)).toEqual([
      squareIndex('c3'),
    ]);
    expect(trial[0].odds.defenders).toHaveLength(3);
    expect(
      trial.find((r) => r.model === Model.All)!.odds.probability,
    ).toBeLessThan(baseline[2].odds.probability);
  });
});
