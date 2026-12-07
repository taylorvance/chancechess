import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from 'playwright';
import { checkFairy } from './check-fairy.mjs';

// A one-shot production check, mounted under a Pages-style subdirectory.
// The temporary HTTP server and browser close before this command exits.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const base = '/chancechess/';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (!pathname.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    const path = resolve(root, pathname.slice(base.length) || 'index.html');
    if (!path.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader(
      'Content-Type',
      types[extname(path)] ?? 'application/octet-stream',
    );
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  const errors = [];
  const engineRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('/engine/')) engineRequests.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const url = `http://127.0.0.1:${server.address().port}${base}`;
  await checkFairy(browser, url);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const settings = () => button('Settings').click();
  const closeSettings = () => button('Close settings').click();
  const dialog = page.getByRole('dialog', { name: 'Game record', exact: true });
  async function load(text) {
    await button('Paste / type record').click();
    await dialog.getByRole('textbox').fill(text);
    await dialog
      .getByRole('button', { name: 'Load record', exact: true })
      .click();
    await dialog.waitFor({ state: 'hidden' });
  }
  async function exported() {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button('↓ Export record').click(),
    ]);
    return JSON.parse(await readFile(await download.path(), 'utf8'));
  }
  await page.goto(url);
  assert.equal(
    await page.getByLabel('Players', { exact: true }).inputValue(),
    'bot',
  );
  await page.getByLabel('Players', { exact: true }).selectOption('local');
  assert.equal(await page.locator('.square').count(), 64);
  assert.equal(await page.locator('.decision-panel').count(), 0);
  assert.equal(await page.locator('.status-message').innerText(), '');
  assert.doesNotMatch(
    await page.locator('main').innerText(),
    /Select a piece|No moves yet/,
  );
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    const box = await page.locator('.replay-bar').boundingBox();
    assert.ok(box.y + box.height <= viewport.height);
  }
  await settings();
  for (const name of [
    'Starting position',
    'Starting FEN',
    'Target self-defense',
    'X-ray support',
    'Strength model',
  ])
    assert.equal(await page.getByLabel(name, { exact: true }).count(), 0);
  assert.equal(
    await page.getByLabel('Self bonus b', { exact: true }).inputValue(),
    '0.5',
  );
  await closeSettings();
  await button('e2 white pawn').click();
  await button('e4 empty, available move').click();
  assert.equal(
    await page.locator('.history-move[aria-current]').innerText(),
    'e4',
  );
  await button('First turn').click();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await button('Latest turn').click();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByLabel('Replay turn').inputValue(), '0');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByLabel('Replay turn').inputValue(), '1');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.getByLabel('Replay turn').inputValue(), '0');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getByLabel('Replay turn').inputValue(), '1');
  await page.keyboard.press('Home');
  assert.equal(await page.getByLabel('Replay turn').inputValue(), '0');
  await page.keyboard.press('End');
  assert.equal(await page.getByLabel('Replay turn').inputValue(), '1');
  await button('↶ Undo').click();
  assert.equal(await page.locator('.move-log li').count(), 0);

  await load('7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1');
  await button('d4 white queen').click();
  assert.match(await page.locator('.exposure-score').innerText(), /40%/);
  assert.match(
    await page.locator('.threat-capturer').innerText(),
    /c5 · 1\.50/,
  );
  assert.match(
    await page.locator('.exposure-summary .contributor').innerText(),
    /d4 · 4\.50/,
  );
  await page.getByLabel('Capture details', { exact: true }).selectOption('34');
  assert.equal(await page.locator('.odds-hint').count(), 1);
  await button('c5 black pawn, capture 86 percent').click();
  await page.locator('.attacking-piece').waitFor({ state: 'hidden' });
  assert.match(await page.locator('.move-log').innerText(), /missed/);
  const record = await exported();
  assert.equal(record.config.selfDefense, true);
  assert.equal(record.config.xraySupport, true);
  await writeFile(
    join(tmpdir(), 'chance-chess-browser-record.json'),
    JSON.stringify(record),
  );
  await page.reload();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await load(JSON.stringify(record));
  await button('Next turn').click();
  assert.deepEqual(await exported(), record);
  await button('Previous turn').click();
  await button('Continue from here').click();
  assert.equal(await page.locator('.move-log li').count(), 0);
  await page.locator('input[type=file]').setInputFiles({
    name: 'record.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(record)),
  });
  await button('Next turn').click();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await button('Copy record').click();
  assert.deepEqual(
    JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
    record,
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('denied');
        },
      },
    }),
  );
  await button('Copy record').click();
  assert.deepEqual(
    JSON.parse(await dialog.getByRole('textbox').inputValue()),
    record,
  );
  await dialog.getByRole('textbox').fill('invalid');
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  await dialog.getByRole('alert').waitFor();
  await dialog
    .getByRole('button', { name: 'Close game record', exact: true })
    .click();

  await load('3r3k/8/8/8/3R4/2P5/1Q6/B6K b - - 0 1');
  await button('d8 black rook').click();
  await page.getByLabel('Capture details', { exact: true }).selectOption('27');
  assert.match(await page.locator('.decision-panel').innerText(), /b2 · 3\.00/);
  assert.match(await page.locator('.decision-panel').innerText(), /a1 · 1\.73/);
  await settings();
  const oddsGuide = page.locator('.math-workbench');
  assert.equal(await oddsGuide.evaluate((guide) => guide.open), false);
  await oddsGuide.getByText('How capture odds work').click();
  await oddsGuide.getByRole('table').waitFor();
  assert.doesNotMatch(
    await oddsGuide.innerText(),
    /Inspect a capture|experiments to consider/i,
  );
  await closeSettings();

  await load('7k/P7/8/8/8/8/8/K7 w - - 0 1');
  await button('a7 white pawn').click();
  await button('a8 empty, available move').click();
  await button('Promote to knight').click();
  await button('a8 white knight').waitFor();
  await button('New game').click();
  await button('e2 white pawn').waitFor();
  assert.deepEqual(
    engineRequests,
    [],
    'Engine must load only when asked to play',
  );
  await page.getByLabel('Players', { exact: true }).selectOption('bot');
  await button('e2 white pawn').click();
  await button('e4 empty, available move').click();
  await page.waitForFunction(
    () => document.querySelectorAll('.move-log li').length === 2,
  );
  await page.getByLabel('Players', { exact: true }).selectOption('local');

  assert.ok(engineRequests.some((url) => url.endsWith('fairy-stockfish.wasm')));

  const players = page.getByLabel('Players', { exact: true });
  await button('New game').click();
  await button('Play for me').click();
  await page.getByRole('heading', { name: 'Black to move' }).waitFor();
  assert.equal(await players.inputValue(), 'local');
  await button('New game').click();
  await players.selectOption('bot-white');
  await page.getByRole('heading', { name: 'Black to move' }).waitFor();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await page.reload();
  assert.equal(await players.inputValue(), 'bot-white');
  assert.match(
    await page.locator('.square').first().getAttribute('aria-label'),
    /^h1 /,
  );
  await players.selectOption('local');

  // Start over during a deliberately slow worker load; its reply must not commit.
  await page.reload();
  await button('New game').click();
  await page.route('**/engine/fairy-stockfish.js', async (route) => {
    await delay(700);
    await route.continue();
  });
  await page.getByLabel('Players', { exact: true }).selectOption('bot');
  await button('e2 white pawn').click();
  await button('e4 empty, available move').click();
  await page.waitForRequest('**/engine/fairy-stockfish.js');
  await button('New game').click();
  await delay(1000);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await page.unroute('**/engine/fairy-stockfish.js');
  await page.getByLabel('Players', { exact: true }).selectOption('local');

  // Imported flags cannot turn off browser rules; New game always opens normally.
  await load(
    JSON.stringify({
      ...record,
      moves: [],
      config: { ...record.config, selfDefense: false, xraySupport: false },
    }),
  );
  assert.equal((await exported()).config.selfDefense, true);
  assert.equal((await exported()).config.xraySupport, true);
  await button('New game').click();
  await button('e2 white pawn').waitFor();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    for (const name of [
      'Settings',
      'First turn',
      'Previous turn',
      'Next turn',
      'Latest turn',
      'Play for me',
    ]) {
      const box = await button(name).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
    }
  }
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-mobile.png'),
    fullPage: true,
  });
  await settings();
  await page
    .getByRole('button', { name: 'Restore probability defaults', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Apply and start new game', exact: true })
    .click();
  assert.equal(await page.getByLabel('Show influence').count(), 0);
  assert.equal(await page.locator('.influence-count').count(), 0);
  // Keep the complete record while navigating a longer history, including
  // black-to-move FENs and scrolling the selected move into view.
  const navigationRecord = {
    ...record,
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 7',
    moves: Array.from(
      { length: 40 },
      (_, i) =>
        [
          { from: 57, to: 42 },
          { from: 1, to: 18 },
          { from: 42, to: 57 },
          { from: 18, to: 1 },
        ][i % 4],
    ),
  };
  await page
    .getByRole('button', { name: 'Paste / type record', exact: true })
    .click();
  await dialog.getByRole('textbox').fill(JSON.stringify(navigationRecord));
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  await page.getByRole('button', { name: 'Latest turn', exact: true }).click();
  assert.equal(await page.locator('.move-log li').count(), 40);
  assert.equal(await page.locator('.move-index').first().innerText(), '7.');
  assert.equal(
    await page
      .locator('.move-log li')
      .first()
      .locator('button')
      .getAttribute('class'),
    'history-move black',
  );
  assert.equal(
    await page.locator('.history-move[aria-current="step"]').innerText(),
    'Nb1',
  );
  assert.ok(
    await page.locator('.move-log').evaluate((list) => list.scrollTop > 0),
  );
  await page.getByRole('button', { name: 'First turn', exact: true }).click();
  assert.equal(
    await page.getByLabel('Replay turn', { exact: true }).inputValue(),
    '0',
  );
  assert.equal(await page.locator('.move-log li').count(), 40);
  assert.equal(
    await page.locator('.move-log').evaluate((list) => list.scrollTop),
    0,
  );
  await page.getByRole('button', { name: 'Next turn', exact: true }).click();
  assert.equal(
    await page.locator('.history-move[aria-current="step"]').innerText(),
    'Nc6',
  );
  assert.equal(
    await page.locator('.move-log').evaluate((list) => list.scrollTop),
    0,
  );
  await page.getByRole('button', { name: 'Latest turn', exact: true }).click();
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-navigation.png'),
    fullPage: true,
  });
  // Show every attack contribution, including x-ray support that cannot capture.
  await load('3r3k/3r4/8/8/3Q4/2P5/8/K7 w - - 0 1');
  await button('d4 white queen').click();
  assert.equal(await page.locator('.threat-list li').count(), 1);
  assert.match(
    await page.locator('.threat-capturer').innerText(),
    /d7 · 3\.35/,
  );
  assert.match(
    await page.locator('.threat-list .contributor').innerText(),
    /d8 · 2\.24/,
  );
  assert.equal(await page.locator('.odds-hint').count(), 1);
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    await page.screenshot({
      path: join(tmpdir(), `chance-chess-exposure-${width}.png`),
      fullPage: true,
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    'Browser smoke passed: fixed browser rules, standard New game, moves, navigation, undo, capture details, x-ray support, promotion, bot, persistence, import/export, clipboard fallback, mobile layout.',
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
