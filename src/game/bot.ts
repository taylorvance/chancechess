import {
  Color,
  file,
  Kind,
  legalMoves,
  moveOutcomes,
  randomStep,
  rank,
  VALUES,
} from './engine';
import type { Config, Move, Position } from './engine';

const SEARCH_PLIES = 2;
const WIN_VALUE = 1000;
const TIE_EPSILON = 1e-9;

// Static estimates remain provisional; terminal king captures dominate material.
function evaluate(position: Position, color: Color): number {
  if (position.winner)
    return position.winner === color ? WIN_VALUE : -WIN_VALUE;
  return position.board.reduce((score, piece, square) => {
    if (!piece) return score;
    const center =
      7 - Math.abs(file(square) - 3.5) - Math.abs(rank(square) - 3.5);
    const advancement =
      piece.color === Color.White ? rank(square) : 7 - rank(square);
    const activity = piece.kind === Kind.King ? 0 : center * 0.03;
    const progress = piece.kind === Kind.Pawn ? advancement * 0.04 : 0;
    const material = piece.kind === Kind.King ? 0 : VALUES[piece.kind];
    return (
      score +
      (piece.color === color ? 1 : -1) * (material + activity + progress)
    );
  }, 0);
}

function moveValue(
  position: Position,
  move: Move,
  config: Config,
  color: Color,
  plies: number,
): number {
  return moveOutcomes(position, move, config).reduce(
    (score, outcome) =>
      score +
      outcome.probability * search(outcome.position, config, color, plies - 1),
    0,
  );
}

function search(
  position: Position,
  config: Config,
  color: Color,
  plies: number,
): number {
  if (plies === 0 || position.winner) return evaluate(position, color);
  const moves = legalMoves(position);
  // Immobility is unresolved, not an adjudicated draw or loss.
  if (!moves.length) return evaluate(position, color);
  const maximize = position.turn === color;
  let best = maximize ? -Infinity : Infinity;
  for (const move of moves) {
    const score = moveValue(position, move, config, color, plies);
    best = maximize ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

// Full two-ply expectiminimax: our move, success/failure, and the opponent's
// best reply with its success/failure. Never inspect future seeded rolls.
export function chooseMove(
  position: Position,
  config: Config,
  policyState: number,
): { move: Move | null; policyState: number } {
  let best: Move | null = null;
  let bestScore = -Infinity;
  let bestTie = -Infinity;
  let state = policyState;
  for (const move of legalMoves(position)) {
    const score = moveValue(
      position,
      move,
      config,
      position.turn,
      SEARCH_PLIES,
    );
    const random = randomStep(state);
    state = random.state;
    if (
      score > bestScore + TIE_EPSILON ||
      (Math.abs(score - bestScore) <= TIE_EPSILON && random.value > bestTie)
    ) {
      best = move;
      bestScore = score;
      bestTie = random.value;
    }
  }
  return { move: best, policyState: state };
}
