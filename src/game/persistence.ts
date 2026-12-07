import { createProjectStorage } from '@taylorvance/tv-shared-web';
import type { ProjectStorage } from '@taylorvance/tv-shared-web';
import {
  DEFAULT_CONFIG,
  Kind,
  PROMOTIONS,
  START_FEN,
  validateConfig,
} from './engine';
import type { Config } from './engine';
import { createSession, parseSession } from './session';
import type { Session } from './session';

export const Opponent = { Local: 'local', BotBlack: 'bot', BotWhite: 'bot-white' } as const;
export type Opponent = (typeof Opponent)[keyof typeof Opponent];
export interface Preferences {
  promotion: Kind;
  opponent: Opponent;
  flipped: boolean;
  seed: string;
  config: Config;
}
export interface SavedPlay {
  session: Session;
  cursor: number;
  preferences: Preferences;
}
// Browser play always uses the agreed rules; the CLI keeps experimental switches.
export function playConfig(config: Config): Config {
  return { ...config, selfDefense: true, xraySupport: true };
}
export function parsePlaySession(text: string): Session {
  const data = JSON.parse(text);
  return parseSession(
    JSON.stringify({ ...data, config: playConfig(data?.config) }),
  );
}
export const playStorage = createProjectStorage('chance-chess');
const defaults = (): SavedPlay => ({
  session: createSession(START_FEN, 'vibe-1', {
    ...DEFAULT_CONFIG,
    selfDefense: true,
    xraySupport: true,
  }),
  cursor: 0,
  preferences: {
    promotion: Kind.Queen,
    opponent: Opponent.BotBlack,
    flipped: false,
    seed: 'vibe-1',
    config: { ...DEFAULT_CONFIG, selfDefense: true, xraySupport: true },
  },
});
export function loadSavedPlay(
  storage: ProjectStorage = playStorage,
): SavedPlay {
  const fallback = defaults();
  try {
    const saved = storage.readJson<SavedPlay>('play');
    if (!saved) return fallback;
    const session = parsePlaySession(JSON.stringify(saved.session));
    const cursor = Number.isInteger(saved.cursor)
      ? Math.max(0, Math.min(saved.cursor, session.moves.length))
      : session.moves.length;
    const preferences = { ...fallback.preferences };
    const p = saved.preferences;
    if (p && typeof p === 'object') {
      if (PROMOTIONS.includes(p.promotion)) preferences.promotion = p.promotion;
      if (Object.values(Opponent).includes(p.opponent))
        preferences.opponent = p.opponent;
      if (typeof p.flipped === 'boolean') preferences.flipped = p.flipped;
      if (typeof p.seed === 'string') preferences.seed = p.seed;
      try {
        validateConfig(p.config);
        preferences.config = playConfig(p.config);
      } catch {
        /* Keep valid defaults for corrupt preferences. */
      }
    }
    return { session, cursor, preferences };
  } catch {
    return fallback;
  }
}
