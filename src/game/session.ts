import {
  applyMove,
  claimDraw,
  DEFAULT_CONFIG,
  fromFen,
  validateConfig,
} from './engine';
import type { Config, Move, Position, TurnResult } from './engine';

type RecordedMove = Move & { recordedCapture?: boolean };

export interface Session {
  initialFen: string;
  seed: string;
  config: Config;
  moves: RecordedMove[];
  drawClaimed?: true;
}
export function createSession(
  initialFen: string,
  seed: string,
  config: Config = DEFAULT_CONFIG,
): Session {
  validateConfig(config);
  fromFen(initialFen, seed);
  return {
    initialFen,
    seed,
    config: {
      alpha: config.alpha,
      attackMultiplier: config.attackMultiplier,
      kingValue: config.kingValue,
      selfBonus: config.selfBonus,
      selfDefense: config.selfDefense,
      xraySupport: config.xraySupport,
    },
    moves: [],
  };
}
export function replay(
  session: Session,
  count = session.moves.length,
): { position: Position; results: TurnResult[] } {
  let position = fromFen(session.initialFen, session.seed);
  const results: TurnResult[] = [];
  for (const move of session.moves.slice(0, count)) {
    const transition = applyMove(
      position,
      move,
      session.config,
      move.recordedCapture,
    );
    position = transition.position;
    results.push(transition.result);
  }
  if (count >= session.moves.length && session.drawClaimed)
    position = claimDraw(position);
  return { position, results };
}
export function parseSession(text: string): Session {
  const data = JSON.parse(text) as Session;
  if (
    !data ||
    typeof data.initialFen !== 'string' ||
    typeof data.seed !== 'string' ||
    !data.config ||
    !Array.isArray(data.moves) ||
    data.moves.length > 10000
  )
    throw new Error('Expected a Chance Chess record (at most 10,000 turns).');
  const session = createSession(data.initialFen, data.seed, data.config);
  for (const move of data.moves) {
    if (!move || !Number.isInteger(move.from) || !Number.isInteger(move.to))
      throw new Error('Invalid move in record.');
    if (
      move.recordedCapture !== undefined &&
      typeof move.recordedCapture !== 'boolean'
    )
      throw new Error('Invalid capture outcome in record.');
  }
  session.moves = data.moves;
  if (data.drawClaimed !== undefined) {
    if (data.drawClaimed !== true) throw new Error('Invalid draw claim in record.');
    session.drawClaimed = true;
  }
  replay(session); // Reject illegal histories before making them playable.
  return session;
}
