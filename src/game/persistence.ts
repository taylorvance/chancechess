import { createProjectStorage } from '@taylorvance/tv-shared-web';
import type { ProjectStorage } from '@taylorvance/tv-shared-web';
import { DEFAULT_CONFIG, Kind, PROMOTIONS, START_FEN } from './engine';
import type { Config } from './engine';
import { createSession, parseSession } from './session';
import type { Session } from './session';

export const Opponent = {
  Local: 'local',
  BotBlack: 'bot',
  BotWhite: 'bot-white',
} as const;
export type Opponent = (typeof Opponent)[keyof typeof Opponent];
export interface Preferences {
  promotion: Kind;
  opponent: Opponent;
  flipped: boolean;
  seedOverride: string;
}
export interface SavedPlay {
  session: Session;
  cursor: number;
  preferences: Preferences;
}
// Browser play always uses the agreed rules; the CLI keeps experimental switches.
function playConfig(config: Config): Config {
  return { ...config, selfDefense: true, xraySupport: true };
}
export const DEFAULT_PLAY_CONFIG = playConfig(DEFAULT_CONFIG);
export function parsePlaySession(text: string): Session {
  const data = JSON.parse(text);
  return parseSession(
    JSON.stringify({ ...data, config: playConfig(data?.config) }),
  );
}
export function generateSeed(): string {
  return crypto.getRandomValues(new Uint32Array(1))[0]
    .toString(16)
    .padStart(8, '0');
}

export const playStorage = createProjectStorage('chance-chess');
const defaults = (): SavedPlay => ({
  session: createSession(START_FEN, generateSeed(), DEFAULT_PLAY_CONFIG),
  cursor: 0,
  preferences: {
    promotion: Kind.Queen,
    opponent: Opponent.BotBlack,
    flipped: false,
    seedOverride: '',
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
      if (typeof p.seedOverride === 'string')
        preferences.seedOverride = p.seedOverride;
    }
    return { session, cursor, preferences };
  } catch {
    return fallback;
  }
}
