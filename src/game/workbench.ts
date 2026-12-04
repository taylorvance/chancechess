import { captureOdds, MODEL_LABELS, Model, squareName } from './engine';
import type { Config, Move, Position } from './engine';

// Counterfactual settings inspect identical geometry without advancing play or RNG.
export function compareCapture(position: Position, move: Move, config: Config) {
  return Object.values(Model).map((model) => ({
    model,
    label: MODEL_LABELS[model],
    odds: captureOdds(position, move, { ...config, model })!,
  }));
}
export function captureExplanation(
  position: Position,
  move: Move,
  config: Config,
): string {
  const odds = captureOdds(position, move, config);
  if (!odds) return 'This move is not a capture.';
  const target = position.board[odds.target]!;
  const capturer = position.board[move.from]!;
  const external = odds.defenders.reduce((n, piece) => n + piece.strength, 0);
  return `${capturer.kind} ${squareName(move.from)}–${squareName(move.to)} against ${target.kind}: A ${odds.attack.toFixed(2)} from ${odds.attackers.length} attacker(s); D ${odds.defense.toFixed(2)} = ${external.toFixed(2)} external + ${(odds.selfDefense?.strength ?? 0).toFixed(2)} target. ${(odds.probability * 100).toFixed(1)}% succeeds; failure spends a turn with both pieces unchanged. Retaliation and quiet alternatives still need inspection.`;
}
