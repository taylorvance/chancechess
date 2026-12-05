import {
  applyMove,
  DEFAULT_CONFIG,
  fromFen,
  RulesVersion,
  validateConfig,
} from './engine';
import type { Config, Move, Position, TurnResult } from './engine';

export interface Session {
  version: RulesVersion;
  initialFen: string;
  seed: string;
  config: Config;
  moves: Move[];
}
export function createSession(
  initialFen: string,
  seed: string,
  config: Config = DEFAULT_CONFIG,
): Session {
  validateConfig(config);
  fromFen(initialFen, seed);
  return {
    version: RulesVersion.Current,
    initialFen,
    seed,
    config: { ...config },
    moves: [],
  };
}
export function replay(
  session: Session,
  count = session.moves.length,
): { position: Position; results: TurnResult[] } {
  let position = fromFen(session.initialFen, session.seed, session.version);
  const results: TurnResult[] = [];
  for (const move of session.moves.slice(0, count)) {
    const transition = applyMove(position, move, session.config);
    position = transition.position;
    results.push(transition.result);
  }
  return { position, results };
}
export function parseSession(text: string): Session {
  const data = JSON.parse(text) as Session;
  if (
    !data ||
    !Object.values(RulesVersion).includes(data.version) ||
    typeof data.initialFen !== 'string' ||
    typeof data.seed !== 'string' ||
    !data.config ||
    !Array.isArray(data.moves) ||
    data.moves.length > 10000
  )
    throw new Error(
      'Expected a version 1 or 2 Chance Chess record (at most 10,000 turns).',
    );
  const session = createSession(data.initialFen, data.seed, data.config);
  for (const move of data.moves) {
    if (!move || !Number.isInteger(move.from) || !Number.isInteger(move.to))
      throw new Error('Invalid move in record.');
  }
  session.version = data.version;
  session.moves = data.moves;
  replay(session); // Reject illegal histories before making them playable.
  return session;
}
