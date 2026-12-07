/* global Response */
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  checkEngineAssets,
  downloadEngine,
  engineSourceBlock,
  readEnginePin,
  sha256,
  updateEngineSource,
} from './engine-assets.mjs';

const fixtures = {
  'fairy-stockfish.js': Buffer.from('engine fixture'),
  'fairy-stockfish.wasm': Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]),
  LICENSE: Buffer.from('license fixture'),
};
const pin = {
  revision: 'a'.repeat(40),
  sha256: Object.fromEntries(
    Object.entries(fixtures).map(([name, bytes]) => [name, sha256(bytes)]),
  ),
};
const fetcher = async (url) => {
  const name = url.split('/').at(-1);
  return new Response(new Uint8Array(fixtures[name]));
};

describe('vendored engine updates', () => {
  it('keeps committed files and generated provenance consistent with the pin', async () => {
    const current = await readEnginePin();
    await checkEngineAssets(
      new URL('../public/engine/', import.meta.url),
      current,
    );
    const source = await readFile(
      new URL('../public/engine/SOURCE.md', import.meta.url),
      'utf8',
    );
    expect(source).toContain(engineSourceBlock(current));
    expect(updateEngineSource(source, current)).toBe(source);
  });

  it('rejects moving refs before making a request', async () => {
    let requested = false;
    await expect(
      downloadEngine('main', pin, async () => {
        requested = true;
        return new Response();
      }),
    ).rejects.toThrow('full, lowercase commit SHA');
    expect(requested).toBe(false);
  });

  it('verifies every file when restoring the current revision', async () => {
    const result = await downloadEngine(pin.revision, pin, fetcher);
    expect(result).toEqual({ files: fixtures, pin });
    await expect(
      downloadEngine(
        pin.revision,
        {
          ...pin,
          sha256: { ...pin.sha256, LICENSE: '0'.repeat(64) },
        },
        fetcher,
      ),
    ).rejects.toThrow('Engine hash mismatch: LICENSE');
  });

  it('records fresh hashes and source links for an explicit new revision', async () => {
    const revision = 'b'.repeat(40);
    const result = await downloadEngine(revision, pin, fetcher);
    expect(result.pin).toEqual({ ...pin, revision });
    const source =
      'before\n<!-- engine-pin:start -->old<!-- engine-pin:end -->\nafter';
    expect(updateEngineSource(source, result.pin)).toBe(
      `before\n${engineSourceBlock(result.pin)}\nafter`,
    );
  });

  it('rejects failed or malformed downloads without returning replacement files', async () => {
    await expect(
      downloadEngine(
        'b'.repeat(40),
        pin,
        async () => new Response('not found', { status: 404 }),
      ),
    ).rejects.toThrow('Download failed (404)');
    await expect(
      downloadEngine('b'.repeat(40), pin, async () => new Response('not wasm')),
    ).rejects.toThrow('Invalid WASM header');
  });
});
