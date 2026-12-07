import { describe, expect, it } from 'vitest';
import { createProjectStorage } from '@taylorvance/tv-shared-web';
import { loadSavedPlay, Opponent } from './persistence';
import { createSession, replay } from './session';
import { SCENARIOS } from './scenarios';
import { DEFAULT_CONFIG, squareIndex, START_FEN } from './engine';

function memoryStorage() {
  const data = new Map<string, string>();
  return createProjectStorage('vibe-chess-test', {
    storage: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
      removeItem: (key) => {
        data.delete(key);
      },
    },
  });
}
describe('saved play', () => {
  it('restores explicit experiment settings', () => {
    const storage = memoryStorage();
    const saved = loadSavedPlay(storage);
    expect(saved.preferences.opponent).toBe(Opponent.BotBlack);
    expect(saved.session.config.selfDefense).toBe(true);
    expect(saved.session.config.attackMultiplier).toBe(2);
    expect(saved.preferences.config.attackMultiplier).toBe(2);
    saved.session.config.attackMultiplier = 1;
    saved.preferences.config.attackMultiplier = 1;
    saved.session.config.selfDefense = false;
    saved.preferences.config.xraySupport = false;
    storage.writeJson(saved, 'play');
    const restored = loadSavedPlay(storage);
    expect(restored.session.config.attackMultiplier).toBe(1);
    expect(restored.preferences.config.attackMultiplier).toBe(1);
    expect(restored.session.config.selfDefense).toBe(true);
    expect(restored.preferences.config.xraySupport).toBe(true);
  });
  it('restores failed captures, exact random state, replay position, and preferences', () => {
    const storage = memoryStorage();
    const saved = loadSavedPlay(storage);
    saved.session = createSession(SCENARIOS[1].fen, 'vibe-1', {
      ...DEFAULT_CONFIG,
      attackMultiplier: 1,
      alpha: 0,
      selfBonus: 0,
    });
    saved.session.moves.push({
      from: squareIndex('b3'),
      to: squareIndex('d5'),
    });
    saved.cursor = 0;
    saved.preferences.opponent = Opponent.Local;
    saved.preferences.flipped = true;
    storage.writeJson(saved, 'play');
    const restored = loadSavedPlay(storage);
    expect(restored.cursor).toBe(0);
    expect(restored.preferences).toEqual(saved.preferences);
    expect(replay(restored.session)).toEqual(
      replay({
        ...saved.session,
        config: {
          ...saved.session.config,
          selfDefense: true,
          xraySupport: true,
        },
      }),
    );
    expect(replay(restored.session).results[0].success).toBe(false);
  });
  it('clamps stale replay cursors without discarding the game', () => {
    const storage = memoryStorage(),
      saved = loadSavedPlay(storage);
    saved.cursor = 999;
    storage.writeJson(saved, 'play');
    expect(loadSavedPlay(storage).cursor).toBe(0);
  });
  it('uses default preferences while retaining a valid game', () => {
    const storage = memoryStorage(),
      saved = loadSavedPlay(storage);
    saved.session.seed = 'keep-me';
    storage.writeJson(
      {
        ...saved,
        preferences: {
          config: { attackMultiplier: 0 },
          opponent: 'unknown',
          flipped: 'yes',
        },
      },
      'play',
    );
    const restored = loadSavedPlay(storage);
    expect(restored.session.seed).toBe('keep-me');
    expect(restored.preferences.opponent).toBe(Opponent.BotBlack);
    expect(restored.preferences.flipped).toBe(false);
    expect(restored.preferences.config.attackMultiplier).toBe(2);
  });
  it('starts safely when saved data is corrupt or storage is unavailable', () => {
    const storage = memoryStorage();
    storage.writeString('{bad', 'play');
    expect(loadSavedPlay(storage).session.initialFen).toBe(START_FEN);
    storage.writeJson({ session: { moves: null } }, 'play');
    expect(loadSavedPlay(storage).session.initialFen).toBe(START_FEN);
    const unavailable = createProjectStorage('vibe-chess-test', {
      storage: null,
    });
    expect(loadSavedPlay(unavailable).session.initialFen).toBe(START_FEN);
  });
});
