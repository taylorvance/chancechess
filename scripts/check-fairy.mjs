/* global Worker, location, performance, setTimeout, clearTimeout */
import { URL } from 'node:url';
import console from 'node:console';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// Use a separate origin-local page with no user storage and deny off-origin traffic.
export async function checkFairy(browser, url) {
  for (const [name, hash] of [
    [
      'fairy-stockfish.js',
      '23f02a72b208b92ee494e949ad75b272d0bd270dd70d86398be4bac441f595be',
    ],
    [
      'fairy-stockfish.wasm',
      '486ed322595b87289d30b247f1588e6bdaaf8c76d073e1bb0091ce3017e77f32',
    ],
  ]) {
    const bytes = await readFile(
      new URL('../dist/engine/' + name, import.meta.url),
    );
    assert.equal(
      createHash('sha256').update(bytes).digest('hex'),
      hash,
      'Unreviewed engine bytes: ' + name,
    );
  }
  const page = await browser.newPage();
  const external = [];
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === new URL(url).origin)
      return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Engine check</title>',
    }),
  );
  await page.goto(url);
  const result = await page.evaluate(async () => {
    const start = performance.now();
    const worker = new Worker(
      new URL('engine/fairy-stockfish.js', location.href),
    );
    const lines = [];
    const command = (input, end) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Engine timeout: ' + input)),
          10000,
        );
        worker.onmessage = ({ data }) => {
          lines.push(data);
          if (data.startsWith(end)) {
            clearTimeout(timer);
            resolve(data);
          }
        };
        worker.onerror = (error) => {
          clearTimeout(timer);
          reject(new Error(error.message));
        };
        worker.postMessage(input);
      });
    try {
      await command('uci', 'uciok');
      worker.postMessage({
        variants: `[chance:chess]\nking = -\ncommoner = k\ncastlingKingPiece = k\nextinctionValue = loss\nextinctionPieceTypes = k\nnMoveRule = 0\nnFoldRule = 0`,
      });
      worker.postMessage('setoption name UCI_Variant value chance');
      worker.postMessage('setoption name Hash value 8');
      await command('isready', 'readyok');
      const loaded = performance.now() - start;
      const positions = [
        '7k/8/8/8/8/8/8/K6R w - - 0 1',
        '8/8/8/8/8/8/4k3/4K3 w - - 0 1',
        'k4r2/8/8/8/8/8/8/4K2R w K - 0 1',
        'k7/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
      ];
      const moves = [];
      for (const fen of positions) {
        worker.postMessage('position fen ' + fen);
        moves.push(await command('go nodes 2000 movetime 100', 'bestmove'));
      }
      // Explicitly search castling across an attacked square and en passant.
      for (const [fen, move] of [
        [positions[2], 'e1g1'],
        [positions[3], 'e5d6'],
      ]) {
        worker.postMessage('position fen ' + fen);
        moves.push(
          await command('go nodes 100 searchmoves ' + move, 'bestmove'),
        );
      }
      return { loaded, elapsed: performance.now() - start, moves, lines };
    } finally {
      worker.terminate();
    }
  });
  await page.close();
  assert.deepEqual(external, [], 'Engine attempted off-origin requests');
  assert.match(result.moves[0], /^bestmove h1h8/);
  assert.match(result.moves[1], /^bestmove e1e2/);
  assert.match(result.moves[4], /^bestmove e1g1/);
  assert.match(result.moves[5], /^bestmove e5d6/);
  assert.ok(
    !result.lines.some((line) => /unknown|invalid|error/i.test(line)),
    result.lines.join('\n'),
  );
  console.log(
    `Fairy-Stockfish: cold load ${Math.round(result.loaded)}ms; six searches ${Math.round(result.elapsed - result.loaded)}ms; no off-origin requests.`,
  );
}
