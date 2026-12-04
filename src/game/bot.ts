import {
  attacks,
  captureOdds,
  captureSquare,
  Color,
  contributors,
  file,
  Kind,
  legalMoves,
  opposite,
  randomStep,
  rank,
  VALUES,
} from './engine';
import type { Config, Move, Position } from './engine';

// A deliberately small heuristic opponent: expected captures, exposure, and activity.
// It is a playtest baseline, not a claim about optimal strategy or variant balance.
const value = (kind: Kind) => (kind === Kind.King ? 1000 : VALUES[kind]);
export function chooseMove(
  position: Position,
  config: Config,
  policyState: number,
): { move: Move | null; policyState: number } {
  let best: Move | null = null,
    bestScore = -Infinity;
  let state = policyState;
  for (const move of legalMoves(position)) {
    const piece = position.board[move.from]!;
    const target = captureSquare(position, move);
    const probability = captureOdds(position, move, config)?.probability ?? 1;
    const gain =
      target === null ? 0 : value(position.board[target]!.kind) * probability;
    const board = position.board.slice();
    board[move.from] = null;
    if (target !== null) board[target] = null;
    board[move.to] = { ...piece, kind: move.promotion ?? piece.kind };
    const hypothetical: Position = {
      ...position,
      board,
      turn: opposite(position.turn),
      enPassant: null,
    };
    let exposure = 0;
    for (const from of contributors(
      hypothetical,
      move.to,
      opposite(piece.color),
    )) {
      exposure = Math.max(
        exposure,
        captureOdds(hypothetical, { from, to: move.to }, config)!.probability *
          value(move.promotion ?? piece.kind),
      );
    }
    const center = (square: number) =>
      7 - Math.abs(file(square) - 3.5) - Math.abs(rank(square) - 3.5);
    const activity = (center(move.to) - center(move.from)) * 0.06;
    const progress =
      piece.kind === Kind.Pawn
        ? (rank(move.to) - rank(move.from)) *
          (piece.color === Color.White ? 0.04 : -0.04)
        : 0;
    const support =
      attacks(hypothetical, move.to).filter(
        (square) => board[square]?.color === piece.color,
      ).length * 0.025;
    const promotion = move.promotion ? value(move.promotion) - 1 : 0;
    const random = randomStep(state);
    state = random.state;
    const score =
      gain +
      probability * (promotion - exposure + activity + progress + support) +
      random.value * 0.08;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return { move: best, policyState: state };
}
