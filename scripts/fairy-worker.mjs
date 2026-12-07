// Run the same pinned engine in a Node worker for CLI self-play and tests.
import { parentPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import console from 'node:console';
import { setTimeout, clearTimeout } from 'node:timers';
import { performance } from 'node:perf_hooks';
import { runInNewContext } from 'node:vm';
const enginePath = new URL('../public/engine/', import.meta.url);
const context = {
  Module: {
    wasmBinary: readFileSync(new URL('fairy-stockfish.wasm', enginePath)),
    onLine: (line) => parentPort.postMessage(line),
  },
  console,
  setTimeout,
  clearTimeout,
  performance,
};
runInNewContext(
  readFileSync(new URL('fairy-stockfish.js', enginePath), 'utf8'),
  context,
);
parentPort.on('message', (message) => context.Module.fsf(message));
