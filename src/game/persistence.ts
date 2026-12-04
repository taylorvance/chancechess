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
import { SCENARIOS } from './scenarios';

export const Opponent = { Local: 'local', Bot: 'bot' } as const;
export type Opponent = (typeof Opponent)[keyof typeof Opponent];
export interface Preferences {
  promotion: Kind;
  opponent: Opponent;
  flipped: boolean;
  showInfluence: boolean;
  scenario: string;
  seed: string;
  config: Config;
  customFen: string;
}
export interface SavedPlay {
  session: Session;
  cursor: number;
  preferences: Preferences;
}
// Keep the original namespace so the Chance Chess rename preserves browser saves.
export const playStorage = createProjectStorage('vibe-chess', { version: 1 });
const defaults = (): SavedPlay => ({
  session: createSession(START_FEN, 'vibe-1', {
    ...DEFAULT_CONFIG,
    selfDefense: true,
    xraySupport: true,
  }),
  cursor: 0,
  preferences: {
    promotion: Kind.Queen,
    opponent: Opponent.Local,
    flipped: false,
    showInfluence: false,
    scenario: 'opening',
    seed: 'vibe-1',
    config: { ...DEFAULT_CONFIG, selfDefense: true, xraySupport: true },
    customFen: '',
  },
});
export function loadSavedPlay(
  storage: ProjectStorage = playStorage,
): SavedPlay {
  const fallback = defaults();
  try {
    const saved = storage.readJson<SavedPlay>('play');
    if (!saved) return fallback;
    const session = parseSession(JSON.stringify(saved.session));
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
      if (typeof p.showInfluence === 'boolean')
        preferences.showInfluence = p.showInfluence;
      if (p.scenario === 'custom' || SCENARIOS.some((s) => s.id === p.scenario))
        preferences.scenario = p.scenario;
      if (typeof p.seed === 'string') preferences.seed = p.seed;
      if (typeof p.customFen === 'string') preferences.customFen = p.customFen;
      try {
        validateConfig(p.config);
        // Opt new games into the trial; preserve old sessions' original rules.
        preferences.config = {
          ...p.config,
          selfDefense: p.config.selfDefense ?? true,
          xraySupport: p.config.xraySupport ?? true,
        };
      } catch {
        /* Keep valid defaults for corrupt preferences. */
      }
    }
    return { session, cursor, preferences };
  } catch {
    return fallback;
  }
}
