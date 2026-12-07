/* global fetch, AbortSignal */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';

export const ENGINE_REPOSITORY = 'VibesDIY/fairy-stockfish-single';
const ASSETS = {
  'fairy-stockfish.js': 'dist/fairy-stockfish.js',
  'fairy-stockfish.wasm': 'dist/fairy-stockfish.wasm',
  LICENSE: 'LICENSE',
};

export function validateRevision(revision) {
  assert.match(revision, /^[a-f0-9]{40}$/, 'Use a full, lowercase commit SHA');
}

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export async function readEnginePin() {
  const pin = JSON.parse(
    await readFile(new URL('./engine-pin.json', import.meta.url), 'utf8'),
  );
  validateRevision(pin.revision);
  for (const name of Object.keys(ASSETS)) {
    assert.match(pin.sha256[name], /^[a-f0-9]{64}$/, `Missing hash: ${name}`);
  }
  return pin;
}

export async function checkEngineAssets(directory, pin) {
  for (const name of Object.keys(ASSETS)) {
    const bytes = await readFile(new URL(name, directory));
    assert.equal(
      sha256(bytes),
      pin.sha256[name],
      'Unreviewed engine bytes: ' + name,
    );
  }
}

// Download everything before the caller replaces any files. Re-fetching the
// current revision also verifies the recorded hashes; new hashes are fingerprints,
// not proof of publisher trust or source/binary correspondence.
export async function downloadEngine(revision, pin, fetcher = fetch) {
  validateRevision(revision);
  const files = {};
  const hashes = {};
  for (const [name, path] of Object.entries(ASSETS)) {
    const url = `https://raw.githubusercontent.com/${ENGINE_REPOSITORY}/${revision}/${path}`;
    const response = await fetcher(url, { signal: AbortSignal.timeout(30000) });
    assert.ok(response.ok, `Download failed (${response.status}): ${url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.ok(bytes.length, 'Empty engine asset: ' + name);
    if (name.endsWith('.wasm')) {
      assert.deepEqual(
        bytes.subarray(0, 8),
        Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]),
        'Invalid WASM header',
      );
    }
    hashes[name] = sha256(bytes);
    if (revision === pin.revision) {
      assert.equal(
        hashes[name],
        pin.sha256[name],
        'Engine hash mismatch: ' + name,
      );
    }
    files[name] = bytes;
  }
  return { files, pin: { revision, sha256: hashes } };
}

export function engineSourceBlock(pin) {
  return `<!-- engine-pin:start -->

These files are unmodified, locally served copies from
[${ENGINE_REPOSITORY} commit ${pin.revision}](https://github.com/${ENGINE_REPOSITORY}/tree/${pin.revision}).
That revision contains the build script, upstream engine pin, compiler workflow,
patch, and loader source needed to identify the corresponding source.

SHA-256 (checked by \`npm run smoke\`):

${Object.entries(pin.sha256)
  .map(([name, hash]) => `- \`${name}\`: \`${hash}\``)
  .join('\n')}

<!-- engine-pin:end -->`;
}

export function updateEngineSource(source, pin) {
  const block = /<!-- engine-pin:start -->[\s\S]*?<!-- engine-pin:end -->/;
  assert.ok(block.test(source), 'Missing generated engine provenance block');
  return source.replace(block, () => engineSourceBlock(pin));
}
