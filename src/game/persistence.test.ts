import { describe, expect, it } from 'vitest';
import { createProjectStorage } from '@taylorvance/tv-shared-web';
import { loadSavedPlay, Opponent } from './persistence';
import { createSession, replay } from './session';
import { SCENARIOS } from './scenarios';
import { squareIndex, START_FEN } from './engine';

function memoryStorage() {
  const data = new Map<string, string>();
  return createProjectStorage('vibe-chess-test', {
    version: 1,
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
  it('opts new games into self-defense without changing a saved legacy game', () => {
    const storage = memoryStorage();
    expect(loadSavedPlay(storage).session.config.selfDefense).toBe(true);
    const saved = loadSavedPlay(storage);
    delete saved.session.config.selfDefense;
    delete saved.preferences.config.selfDefense;
    delete saved.session.config.xraySupport;
    delete saved.preferences.config.xraySupport;
    storage.writeJson(saved, 'play');
    const restored = loadSavedPlay(storage);
    expect(restored.session.config.selfDefense).toBeUndefined();
    expect(restored.preferences.config.selfDefense).toBe(true);
    expect(restored.session.config.xraySupport).toBeUndefined();
    expect(restored.preferences.config.xraySupport).toBe(true);
  });
  it('restores failed captures, exact random state, replay position, and preferences', () => {
    const storage = memoryStorage();
    const saved = loadSavedPlay(storage);
    saved.session = createSession(SCENARIOS[1].fen, 'vibe-1');
    saved.session.moves.push({
      from: squareIndex('b3'),
      to: squareIndex('d5'),
    });
    saved.cursor = 0;
    saved.preferences.opponent = Opponent.Bot;
    saved.preferences.flipped = true;
    saved.preferences.showInfluence = true;
    storage.writeJson(saved, 'play');
    const restored = loadSavedPlay(storage);
    expect(restored.cursor).toBe(0);
    expect(restored.preferences).toEqual(saved.preferences);
    expect(replay(restored.session)).toEqual(replay(saved.session));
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
    expect(restored.preferences.opponent).toBe(Opponent.Local);
    expect(restored.preferences.flipped).toBe(false);
    expect(restored.preferences.config.attackMultiplier).toBe(1);
  });
  it('starts safely when saved data is corrupt or storage is unavailable', () => {
    const storage = memoryStorage();
    storage.writeString('{bad', 'play');
    expect(loadSavedPlay(storage).session.initialFen).toBe(START_FEN);
    storage.writeJson({ session: { version: 99 } }, 'play');
    expect(loadSavedPlay(storage).session.initialFen).toBe(START_FEN);
    const unavailable = createProjectStorage('vibe-chess-test', {
      storage: null,
    });
    expect(loadSavedPlay(unavailable).session.initialFen).toBe(START_FEN);
  });
});
