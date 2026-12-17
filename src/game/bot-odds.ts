import {
  applyMove,
  captureOdds,
  captureSquare,
  Kind,
  legalMoves,
  opposite,
  VALUES,
} from './engine';
import type { Config, Move, Position, Transition } from './engine';

const blend = (p: number, hit: number, miss: number) =>
  p * hit + (1 - p) * miss;

function kingCaptureChance(position: Position, moves: Move[], config: Config) {
  const opponent = opposite(position.turn);
  const king = position.board.findIndex(
    (piece) => piece?.kind === Kind.King && piece.color === opponent,
  );
  let best = 0;
  for (const move of moves) {
    if (move.to === king) {
      best = Math.max(best, captureOdds(position, move, config)!.probability);
    }
  }
  return best;
}

function tradeGain(move: Move, captured: Kind | null) {
  return (
    (captured && captured !== Kind.King ? VALUES[captured] : 0) +
    (move.promotion ? VALUES[move.promotion] - VALUES[Kind.Pawn] : 0)
  );
}

function expectedReplyLoss(position: Position, config: Config) {
  let worst = 0;
  for (const reply of legalMoves(position)) {
    const target = captureSquare(position, reply);
    if (target === null) continue;
    const captured = position.board[target]!.kind;
    if (captured === Kind.King) continue;
    const odds = captureOdds(position, reply, config)!;
    worst = Math.max(worst, odds.probability * tradeGain(reply, captured));
  }
  return worst;
}

function nearBest(ranked: { move: Move; score: number }[], tolerance: number) {
  ranked.sort((a, b) => b.score - a.score);
  return ranked
    .filter(({ score }) => score >= ranked[0].score - tolerance)
    .map(({ move }) => move);
}

// Fairy supplies the default move. Check alternatives when the immediate
// king odds or expected cost of a capture justify it.
export function botCandidates(
  position: Position,
  moves: Move[],
  suggested: Move,
  config: Config,
): Move[] {
  let miss: Position | undefined;
  function hit(move: Move) {
    const capture = captureSquare(position, move) !== null;
    return applyMove(position, move, config, capture ? true : undefined);
  }

  // Every missed capture spends the turn on the same board.
  function missed(move: Move) {
    miss ??= applyMove(position, move, config, false).position;
    return miss;
  }

  function replyKingChance(reply: Position) {
    return kingCaptureChance(reply, legalMoves(reply), config);
  }

  let missKingChance: number | undefined;
  function kingOdds(move: Move, outcome: Transition) {
    const { probability } = outcome.result;
    if (probability < 1) missKingChance ??= replyKingChance(missed(move));
    return {
      win: outcome.position.winner ? probability : 0,
      loss: blend(
        probability,
        replyKingChance(outcome.position),
        missKingChance ?? 0,
      ),
    };
  }

  const originalHit = hit(suggested);
  const original = kingOdds(suggested, originalHit);
  if (
    original.loss >= 0.15 ||
    kingCaptureChance(position, moves, config) > original.win + 0.1
  ) {
    const balance = position.board.reduce((sum, piece) => {
      if (!piece || piece.kind === Kind.King) return sum;
      return (
        sum + (piece.color === position.turn ? 1 : -1) * VALUES[piece.kind]
      );
    }, 0);
    const advantage = 0.8 * Math.tanh(balance / 10);
    const utility = ({ win, loss }: typeof original) =>
      win - loss + (1 - win - loss) * advantage;
    const ranked = moves.map((move) => ({
      move,
      score: utility(kingOdds(move, hit(move))),
    }));
    if (
      Math.max(...ranked.map(({ score }) => score)) <
      utility(original) + 0.1
    ) {
      return [suggested];
    }
    return nearBest(ranked, 0.025);
  }

  if (original.win || !originalHit.result.captured) return [suggested];

  let missReplyLoss: number | undefined;
  function exchange(move: Move, outcome: Transition) {
    const { probability, captured } = outcome.result;
    if (probability < 1)
      missReplyLoss ??= expectedReplyLoss(missed(move), config);
    return blend(
      probability,
      tradeGain(move, captured) - expectedReplyLoss(outcome.position, config),
      -(missReplyLoss ?? 0),
    );
  }

  const originalExchange = exchange(suggested, originalHit);
  if (originalExchange > -1.25) return [suggested];

  const ranked = moves.flatMap((move) => {
    const outcome = hit(move);
    const { win, loss } = kingOdds(move, outcome);
    if (win || loss > original.loss + 0.05) return [];
    const score = exchange(move, outcome);
    return score >= originalExchange + 1.25 ? [{ move, score }] : [];
  });
  return ranked.length ? nearBest(ranked, 0.65) : [suggested];
}
