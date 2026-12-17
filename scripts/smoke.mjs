import assert from 'node:assert/strict';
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
  const settingsDialog = page.getByRole('dialog', { name: 'Settings' });
  const seedField = settingsDialog.getByLabel('Seed for next game');
  const currentSeed = settingsDialog.locator('.current-seed code');
  const dialog = page.getByRole('dialog', { name: 'Game record', exact: true });
  async function load(text) {
    await button('Game record').click();
    await dialog.getByRole('textbox').fill(text);
    await dialog
      .getByRole('button', { name: 'Load record', exact: true })
      .click();
    await dialog.waitFor({ state: 'hidden' });
  }
  async function shownRecord() {
    await button('Game record').click();
    await page.waitForFunction(() => {
      const field = document.getElementById('record-text');
      return field.value && field.selectionStart === 0 &&
        field.selectionEnd === field.value.length;
    });
    const raw = await dialog.getByRole('textbox').inputValue();
    await button('Close game record').click();
    return raw;
  }
  await page.goto(url);
  const appearance = (theme) => button(`Appearance: ${theme}. Change theme.`);
  const waitForTheme = (theme) =>
    page.waitForFunction(
      (expected) =>
        document.defaultView.getComputedStyle(document.documentElement)
          .colorScheme === expected,
      theme,
    );
  await page.emulateMedia({ colorScheme: 'light' });
  await waitForTheme('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await waitForTheme('dark');
  await settings();
  await appearance('System').click();
  await waitForTheme('light');
  await appearance('Light').click();
  await page.emulateMedia({ colorScheme: 'light' });
  await waitForTheme('dark');
  await page.reload();
  await waitForTheme('dark');
  await settings();
  await appearance('Dark').click();
  await waitForTheme('light');
  await closeSettings();
  const footer = page.getByRole('contentinfo');
  assert.equal(
    await footer
      .getByRole('link', { name: 'Source', exact: true })
      .getAttribute('href'),
    'https://github.com/taylorvance/chancechess',
  );
  assert.equal(
    await footer
      .getByRole('link', { name: 'tvprograms.tech', exact: true })
      .getAttribute('href'),
    'https://tvprograms.tech',
  );
  assert.equal(
    await page.getByLabel('Players', { exact: true }).inputValue(),
    'bot',
  );
  await page.getByLabel('Players', { exact: true }).selectOption('local');
  assert.equal(await page.locator('.square').count(), 64);
  assert.equal(await page.locator('.decision-panel').count(), 0);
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
  await seedField.focus();
  assert.equal(
    await seedField.evaluate((field) => {
      const style = document.defaultView.getComputedStyle(field);
      return field.matches(':focus-visible') &&
        parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset) <= 0;
    }),
    true,
    'seed focus outline stays within the input bounds',
  );
  for (const name of [
    'Starting position',
    'Starting FEN',
    'Target self-defense',
    'X-ray support',
    'Strength model',
    'Strength exponent α',
    'Attack multiplier k',
    'Self bonus b',
    'King base value',
  ])
    assert.equal(await page.getByLabel(name, { exact: true }).count(), 0);
  assert.equal(await seedField.inputValue(), '');
  const initialSeed = await currentSeed.innerText();
  assert.match(initialSeed, /^[0-9a-f]{8}$/);
  await closeSettings();
  await button('New game').click();
  await settings();
  const freshSeed = await currentSeed.innerText();
  assert.match(freshSeed, /^[0-9a-f]{8}$/);
  assert.notEqual(freshSeed, initialSeed);
  await seedField.fill('vibe-1');
  assert.equal(await currentSeed.innerText(), freshSeed);
  await closeSettings();
  for (let game = 0; game < 2; game += 1) {
    await button('New game').click();
    assert.match(await shownRecord(), /\[Seed "vibe-1"\]/);
  }
  const boardStatus = page.locator('.board-status');
  assert.equal(await boardStatus.innerText(), 'White to move');
  const boardBox = await page.locator('.board-frame').boundingBox();
  const statusBox = await boardStatus.boundingBox();
  const replayBox = await page.locator('.move-navigation').boundingBox();
  assert.ok(boardBox.y + boardBox.height <= statusBox.y);
  assert.ok(statusBox.y + statusBox.height <= replayBox.y);
  await button('e2 white pawn').click();
  await button('e4 empty, available move').click();
  assert.equal(await boardStatus.innerText(), 'Black to move');
  assert.equal(
    await page.locator('.history-move[aria-current]').innerText(),
    'e4',
  );
  const replayCounter = page.getByLabel('Replay position');
  const liveCounterBox = await replayCounter.boundingBox();
  const latestIcon = button('Latest turn').locator('svg');
  const liveIconBox = await latestIcon.boundingBox();
  await button('First turn').click();
  assert.deepEqual(await replayCounter.boundingBox(), liveCounterBox);
  assert.deepEqual(await latestIcon.boundingBox(), liveIconBox);
  assert.equal(await boardStatus.innerText(), 'White to move');
  assert.equal(await page.locator('.move-log li').count(), 1);
  await button('Latest turn').click();
  await page.evaluate(() => document.activeElement?.blur());
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.getByLabel('Replay position').innerText(), '0 / 1');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getByLabel('Replay position').innerText(), '1 / 1');
  await button('e4 white pawn').click();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByLabel('Replay position').innerText(), '0 / 1');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByLabel('Replay position').innerText(), '1 / 1');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.getByLabel('Replay position').innerText(), '0 / 1');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getByLabel('Replay position').innerText(), '1 / 1');
  await button('Flip board').focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.getByLabel('Replay position').innerText(), '0 / 1');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.getByLabel('Replay position').innerText(), '1 / 1');
  await page.keyboard.press('ArrowUp');
  assert.equal(await page.getByLabel('Replay position').innerText(), '0 / 1');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.getByLabel('Replay position').innerText(), '1 / 1');
  await page.keyboard.press('Home');
  assert.equal(await page.getByLabel('Replay position').innerText(), '0 / 1');
  await page.keyboard.press('End');
  assert.equal(await page.getByLabel('Replay position').innerText(), '1 / 1');
  const undoButton = page.locator('.move-record-heading').getByRole('button', { name: 'Undo' });
  await undoButton.click();
  assert.equal(await page.locator('.move-log li').count(), 0);

  await load('r6k/8/8/8/8/8/8/K7 w - - 0 1');
  assert.match(
    await button('a1 white king').getAttribute('aria-description'),
    /Incoming capture: 82 percent from black rook on a8/,
  );
  assert.equal(await page.locator('.capture-odds').count(), 0);

  await load('r6k/8/8/8/8/8/8/K6r w - - 0 1');
  await button('a1 white king').click();
  assert.equal(await page.locator('.threat-odds').count(), 1);
  assert.deepEqual(
    (await page.locator('.threat-source').evaluateAll(
      (squares) => squares.map((square) => square.getAttribute('aria-label')),
    )).sort(),
    ['a8 black rook', 'h1 black rook'],
  );

  await load('7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1');
  assert.equal(await page.locator('.threat-source').count(), 0);
  const replayTop = (await page.locator('.replay-bar').boundingBox()).y;
  await button('c5 black pawn').click();
  assert.equal((await page.locator('.replay-bar').boundingBox()).y, replayTop);
  assert.match(await page.locator('.board-readout').innerText(), /White threat\s+Qxc5 · 86%/);
  assert.equal(await page.locator('.capture-odds').count(), 0);
  assert.equal(await page.locator('.threat-source').getAttribute('aria-label'), 'd4 white queen');
  await button('d4 white queen').click();
  const pawn = button('c5 black pawn, capture 86 percent');
  assert.equal(await pawn.locator('.capture-odds').innerText(), '86%');
  assert.match(await page.locator('.board-readout').innerText(), /Threat if Black moved\s+cxd4 · 40%/);
  assert.equal(await button('d4 white queen').locator('.threat-odds').innerText(), '40%');
  assert.equal(await pawn.evaluate((square) => square.classList.contains('threat-source')), true);
  assert.equal(await pawn.locator('.capture-odds').innerText(), '86%');
  const exposureDetails = page.locator('.exposure-details');
  assert.equal(await exposureDetails.evaluate((details) => details.open), false);
  await exposureDetails.locator('summary').click();
  assert.match(await page.locator('.exposure-score').innerText(), /40%/);
  assert.match(
    await page.locator('.threat-capturer').innerText(),
    /c5 · 2\.50/,
  );
  assert.match(
    await page.locator('.exposure-summary .contributor').innerText(),
    /d4 · 7\.50/,
  );
  await page.getByLabel('Capture details', { exact: true }).selectOption('34');
  assert.equal(await page.locator('.odds-hint').count(), 1);
  await button('c5 black pawn, capture 86 percent').click();
  await page.locator('.attacking-piece').waitFor({ state: 'hidden' });
  assert.equal(await button('1. Qxc5 · missed').innerText(), 'Qxc5~');
  const missBadge = page.locator('.capture-failure .capture-badge');
  assert.equal(await missBadge.innerText(), 'Miss');
  assert.equal(await page.locator('.threat-source').count(), 0);
  const captureResult = page.locator('.probability.outcome-failure');
  const rollDetails = page.locator('.decision-panel').getByText(/^Roll /);
  const roll = await rollDetails.innerText();
  await page.waitForTimeout(2500);
  assert.equal(await captureResult.count(), 1, 'capture result survives the old timeout');
  await button('d4 white queen').click();
  assert.equal(await captureResult.count(), 0, 'inspection takes priority');
  assert.equal(await page.locator('.move-dot, .capture-odds').count(), 0);
  await button('d4 white queen').press('Escape');
  assert.equal(await rollDetails.innerText(), roll);
  await button('Dismiss capture result').click();
  await button('d4 white queen').click();
  await button('d4 white queen').click();
  assert.equal(await captureResult.count(), 0, 'dismissal survives inspection');
  await button('1. Qxc5 · missed').click();
  assert.equal(await rollDetails.innerText(), roll, 'history reopens a dismissed result');
  const record = await shownRecord();
  assert.match(record, /^\[Variant "Chance Chess"\]/);
  assert.match(record, /1\. Qxc5~ \*$/);
  await writeFile(join(tmpdir(), 'chance-chess-browser-record.pgn'), record);
  const jsonRecord = {
    seed: 'vibe-1',
    initialFen: '7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1',
    config: {
      alpha: 0.5,
      attackMultiplier: 2,
      kingValue: 1,
      selfBonus: 1.5,
      selfDefense: true,
      xraySupport: true,
    },
  };
  await page.reload();
  assert.equal(await page.locator('.move-log li').count(), 1);
  assert.equal(await missBadge.count(), 1, 'reload restores the miss');
  await button('h8 black king').click();
  assert.equal(await missBadge.count(), 1, 'selecting a reply keeps the miss');
  await button('h7 empty, available move').click();
  assert.equal(await missBadge.count(), 0, 'the reply clears the miss');
  assert.equal(await captureResult.count(), 0, 'the reply advances past the result');
  await button('1. Qxc5 · missed').click();
  assert.equal(await rollDetails.innerText(), roll, 'history recovers the roll after a reply');
  await button('Next turn').click();
  await button('Previous turn').click();
  assert.equal(await missBadge.count(), 1, 'reviewing the missed turn restores the badge');
  await load(record);
  assert.equal(await missBadge.count(), 0);

  const analysisMode = button('Analysis mode');
  assert.equal(await analysisMode.getAttribute('aria-pressed'), 'false');
  await analysisMode.scrollIntoViewIfNeeded();
  const analysisButtonBox = await analysisMode.boundingBox();
  const reviewCounterBox = await replayCounter.boundingBox();
  const toggleAnalysisAtSamePoint = () => page.mouse.click(
    analysisButtonBox.x + analysisButtonBox.width / 2,
    analysisButtonBox.y + analysisButtonBox.height / 2,
  );
  await toggleAnalysisAtSamePoint();
  assert.equal(await analysisMode.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await analysisMode.boundingBox(), analysisButtonBox);
  assert.deepEqual(await replayCounter.boundingBox(), reviewCounterBox);
  await toggleAnalysisAtSamePoint();
  assert.equal(await analysisMode.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await analysisMode.boundingBox(), analysisButtonBox);
  await toggleAnalysisAtSamePoint();
  const analysisLine = page.getByRole('region', { name: 'Analysis variation' });
  await analysisLine.waitFor();
  const originalMiss = button('1. Qxc5 · missed');
  await originalMiss.waitFor();
  const latestTurn = button('Latest turn');
  assert.equal(await latestTurn.locator('svg').count(), 1);
  assert.equal(await latestTurn.innerText(), '');
  assert.equal(await page.locator('.board-frame.reviewing').count(), 1);
  const missNext = page.getByRole('switch', { name: 'Miss next capture' });
  await missNext.click();
  await button('d4 white queen').click();
  await button('d5 empty, available move').click();
  await button('h8 black king').click();
  await button('h7 empty, available move').click();
  assert.equal(await missNext.isChecked(), true);
  await button('d5 white queen').click();
  await page.getByRole('button', { name: /^c5 black pawn, capture / }).click();
  assert.equal(await missNext.isChecked(), false);
  assert.equal(await missBadge.count(), 1);
  assert.doesNotMatch(await page.locator('.decision-panel').innerText(), /Roll /);
  await button('Previous turn').click();
  await button('d5 white queen').click();
  await page.getByRole('button', { name: /^c5 black pawn, capture / }).click();
  await button('c5 white queen').waitFor();
  assert.equal(await missBadge.count(), 0);
  await originalMiss.click();
  await button('d4 white queen').waitFor();
  assert.equal(await missBadge.count(), 1);
  await analysisLine.locator('.history-move').last().click();
  await button('c5 white queen').waitFor();
  await analysisMode.click();
  assert.equal(await analysisMode.getAttribute('aria-pressed'), 'false');
  assert.equal(await missNext.count(), 0);
  await button('d4 white queen').waitFor();
  assert.equal(await shownRecord(), record);
  assert.equal(await page.locator('.replay-bar output').innerText(), '0 / 1');

  await button('Next turn').click();
  assert.equal(await missBadge.count(), 1, 'replay restores the miss');
  assert.deepEqual(await shownRecord(), record);
  await analysisMode.click();
  await button('h8 black king').click();
  await button('h7 empty, available move').click();
  assert.equal(await replayCounter.innerText(), '2 / 2');
  await button('Previous turn').click();
  assert.equal(await missBadge.count(), 1);
  await page.keyboard.press('ArrowLeft');
  await button('d4 white queen').waitFor();
  assert.equal(await replayCounter.innerText(), '0 / 2');
  assert.equal(await missBadge.count(), 0);
  await button('Latest turn').click();
  await button('h7 black king').waitFor();
  await analysisMode.click();
  assert.equal(await missBadge.count(), 1);
  await button('Previous turn').click();
  await button('Continue from here').click();
  assert.equal(await page.locator('.move-log li').count(), 0);
  await load(record);
  await button('Next turn').click();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await button('Game record').click();
  await dialog.getByRole('textbox').fill(record.replace('Qxc5~', 'Qxc5'));
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  assert.match(await dialog.getByRole('alert').innerText(), /Qxc5 replayed as a miss/);
  await dialog
    .getByRole('button', { name: 'Close game record', exact: true })
    .click();

  // Seedless records take the capture outcome as written, even if it differs
  // from the roll produced by the seed in the original record.
  await settings();
  assert.equal(await seedField.inputValue(), 'vibe-1');
  await button('Clear seed override').click();
  assert.equal(await seedField.inputValue(), '');
  assert.equal(await seedField.evaluate((field) => field === document.activeElement), true);
  await closeSettings();
  const seedless = record.replace(/^\[Seed .*\]\n/m, '').replace('Qxc5~', 'Qxc5');
  await load(seedless);
  await button('Next turn').click();
  await button('c5 white queen').waitFor();
  await page.reload();
  await button('c5 white queen').waitFor();
  assert.equal(await shownRecord(), seedless);
  await load(record);
  await settings();
  assert.equal(await currentSeed.innerText(), 'vibe-1');
  assert.equal(await seedField.inputValue(), '');
  await closeSettings();

  await load('3r3k/8/8/8/3R4/2P5/1Q6/B6K b - - 0 1');
  await button('d8 black rook').click();
  await page.getByLabel('Capture details', { exact: true }).selectOption('27');
  assert.match(await page.locator('.decision-panel').innerText(), /b2 · 3\.00/);
  assert.match(await page.locator('.decision-panel').innerText(), /a1 · 1\.73/);
  const help = button('How to play');
  await help.click();
  const oddsGuide = page.locator('.math-workbench');
  assert.equal(await oddsGuide.evaluate((guide) => guide.open), false);
  await oddsGuide.getByText('How capture odds work').click();
  await oddsGuide.getByRole('table').waitFor();
  assert.equal(await oddsGuide.getByRole('button').count(), 0);
  assert.doesNotMatch(
    await oddsGuide.innerText(),
    /Inspect a capture|experiments to consider/i,
  );
  await button('Close help').click();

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
  await page.locator('.move-log li').first().waitFor();
  assert.equal(await players.inputValue(), 'local');
  await button('New game').click();
  await players.selectOption('bot-white');
  await page.locator('.move-log li').first().waitFor();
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
  const spinner = boardStatus.locator('.bot-spinner');
  await spinner.waitFor({ state: 'visible' });
  assert.equal(await boardStatus.innerText(), 'Black thinking…');
  assert.equal(await button('Play for me').isDisabled(), true);
  assert.equal(await spinner.evaluate((element) => element.offsetWidth), 12);
  await button('New game').click();
  await spinner.waitFor({ state: 'hidden' });
  await delay(1000);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await page.unroute('**/engine/fairy-stockfish.js');
  await page.route('**/engine/fairy-stockfish.js', (route) => route.abort());
  await button('e2 white pawn').click();
  await button('e4 empty, available move').click();
  await button('Retry bot').waitFor();
  await button('a7 black pawn').click({ position: { x: 2, y: 2 } });
  await button('a6 empty, available move').click({ position: { x: 2, y: 2 } });
  assert.equal(await page.locator('.move-log li').count(), 2);
  await page.unroute('**/engine/fairy-stockfish.js');
  await page.getByLabel('Players', { exact: true }).selectOption('local');

  const repetitionPgn = '[Variant "Chance Chess"]\n\n1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8';
  await load(`${repetitionPgn} *`);
  await button('Latest turn').click();
  await button('Claim draw').click();
  assert.equal(await boardStatus.innerText(), 'Draw by threefold repetition');
  assert.match(await shownRecord(), /1\/2-1\/2$/);
  await page.reload();
  await page.getByText('Draw by threefold repetition', { exact: true }).waitFor();
  await button('Previous turn').click();
  await button('Continue from here').click();
  assert.match(await shownRecord(), /\*$/);
  await load(`${repetitionPgn} 5. Nf3 Nf6 6. Ng1 Ng8 7. Nf3 Nf6 8. Ng1 Ng8 1/2-1/2`);
  await button('Latest turn').click();
  assert.equal(await boardStatus.innerText(), 'Draw by fivefold repetition');

  // Imported flags cannot turn off browser rules; New game always opens normally.
  await load(
    JSON.stringify({
      ...jsonRecord,
      moves: [],
      config: { ...jsonRecord.config, selfBonus: 0.5, selfDefense: false, xraySupport: false },
    }),
  );
  const imported = await shownRecord();
  assert.doesNotMatch(imported, /SelfDefense|XraySupport/);
  assert.match(imported, /\[SelfBonus "0\.5"\]/);
  await button('New game').click();
  await button('e2 white pawn').waitFor();
  assert.doesNotMatch(await shownRecord(), /SelfBonus|\[FEN /);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const titleBox = await page.locator('.wordmark').boundingBox();
    const newGameBox = await button('New game').boundingBox();
    assert.ok(
      titleBox.height <= 44 && titleBox.x + titleBox.width <= newGameBox.x,
    );
    const headerActions = await page.locator('.header-actions').boundingBox();
    assert.ok(headerActions.x - (newGameBox.x + newGameBox.width) >= 10);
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
      'Analysis mode',
      'Play for me',
      'Undo',
    ]) {
      const box = await button(name).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
    }
  }
  const helpIcon = await help.locator('svg').boundingBox();
  const settingsIcon = await button('Settings').locator('svg').boundingBox();
  assert.equal(helpIcon.height, settingsIcon.height);
  const helpBox = await help.boundingBox();
  assert.ok(helpBox.width >= 44 && helpBox.height >= 44);
  await help.click();
  const helpDialog = page.getByRole('dialog', { name: 'How to play' });
  await helpDialog.waitFor();
  const rulesBox = await helpDialog.boundingBox();
  assert.ok(rulesBox.x >= 0 && rulesBox.x + rulesBox.width <= 320);
  assert.ok(Math.abs(rulesBox.x + rulesBox.width / 2 - 160) < 1);
  if (!(await oddsGuide.evaluate((guide) => guide.open))) {
    await oddsGuide.getByText('How capture odds work').click();
  }
  await oddsGuide.getByRole('table').waitFor();
  const helpBody = helpDialog.locator('.header-dialog-body');
  assert.equal(await helpBody.evaluate((el) => el.scrollWidth > el.clientWidth), false);
  const heading = helpDialog.getByRole('heading', { name: 'How to play' });
  const headingBeforeScroll = await heading.boundingBox();
  const scrolled = await helpBody.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    return el.scrollTop;
  });
  assert.ok(scrolled > 0);
  assert.equal((await heading.boundingBox()).y, headingBeforeScroll.y);
  await page.mouse.click(1, 1);
  await helpDialog.waitFor({ state: 'hidden' });
  await help.click();
  assert.equal(await heading.evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Tab');
  assert.equal(await button('Close help').evaluate((el) => el.matches(':focus-visible')), true);
  await page.keyboard.press('Escape');
  await helpDialog.waitFor({ state: 'hidden' });

  const flip = page
    .getByRole('region', { name: 'Replay controls' })
    .getByRole('button', { name: 'Flip board' });
  const firstSquare = page.locator('.square').first();
  assert.match(await firstSquare.getAttribute('aria-label'), /^a8 /);
  await flip.click();
  assert.match(await firstSquare.getAttribute('aria-label'), /^h1 /);
  await flip.click();

  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-mobile.png'),
    fullPage: true,
  });
  await settings();
  assert.equal(await settingsDialog.getByRole('spinbutton').count(), 0);
  assert.equal(await seedField.count(), 1);
  assert.equal(await settingsDialog.getByRole('button', { name: /Apply and start|Restore probability/ }).count(), 0);
  await page.mouse.click(1, 1);
  await settingsDialog.waitFor({ state: 'hidden' });
  assert.equal(await page.getByLabel('Show influence').count(), 0);
  assert.equal(await page.locator('.influence-count').count(), 0);
  // Keep the complete record while navigating a longer history, including
  // black-to-move FENs and scrolling the selected move into view.
  const knightLoop = [
    { from: 57, to: 42 },
    { from: 1, to: 18 },
    { from: 42, to: 57 },
    { from: 18, to: 1 },
  ];
  const navigationRecord = {
    ...jsonRecord,
    initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 7',
    moves: [
      ...knightLoop, ...knightLoop, ...knightLoop,
      { from: 48, to: 40 }, { from: 8, to: 16 },
      ...knightLoop, ...knightLoop, ...knightLoop,
      { from: 49, to: 41 }, { from: 9, to: 17 },
      ...knightLoop, ...knightLoop, ...knightLoop,
    ],
  };
  await page
    .getByRole('button', { name: 'Game record', exact: true })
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
    await page.locator('.move-log').evaluate((list) => list.scrollLeft > 0),
  );
  await page.getByRole('button', { name: 'First turn', exact: true }).click();
  assert.equal(
    await page.getByLabel('Replay position').innerText(),
    '0 / 40',
  );
  assert.equal(await page.locator('.move-log li').count(), 40);
  assert.equal(
    await page.locator('.move-log').evaluate((list) => list.scrollLeft),
    0,
  );
  await page.getByRole('button', { name: 'Next turn', exact: true }).click();
  assert.equal(
    await page.locator('.history-move[aria-current="step"]').innerText(),
    'Nc6',
  );
  assert.equal(
    await page.locator('.move-log').evaluate((list) => list.scrollLeft),
    0,
  );
  await page.getByRole('button', { name: 'Latest turn', exact: true }).click();
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-navigation.png'),
    fullPage: true,
  });
  assert.ok(
    await page.locator('.move-log').evaluate((list) => list.scrollHeight === list.clientHeight),
    'mobile history stays on a single line',
  );
  // Show every attack contribution, including x-ray support that cannot capture.
  await load('3r3k/3r4/8/8/3Q4/2P5/8/K7 w - - 0 1');
  await button('d4 white queen').click();
  await exposureDetails.locator('summary').click();
  assert.equal(await page.locator('.threat-list li').count(), 1);
  assert.match(
    await page.locator('.threat-capturer').innerText(),
    /d7 · 5\.59/,
  );
  assert.match(
    await page.locator('.threat-list .contributor').innerText(),
    /d8 · 2\.24/,
  );
  assert.equal(await page.locator('.odds-hint').count(), 1);
  await exposureDetails.locator('summary').click();
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const queen = button('d4 white queen');
    await queen.click();
    const rookBefore = await button('d7 black rook').locator('.piece').boundingBox();
    await queen.click();
    const rookAfter = await button('d7 black rook, capture 66 percent').locator('.piece').boundingBox();
    assert.deepEqual(rookAfter, rookBefore, 'capture odds keep the piece in place');
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    assert.ok(await page.locator('.board-odds').evaluateAll((badges) =>
      badges.every((badge) => {
        const pill = badge.getBoundingClientRect();
        const square = badge.closest('.square').getBoundingClientRect();
        return pill.left >= square.left && pill.right <= square.right;
      }),
    ));
    assert.match(await page.locator('.board-readout').innerText(), /Threat if Black moved\s+Rxd4 · 65%/);
    await page.screenshot({
      path: join(tmpdir(), `chance-chess-threats-${width}.png`),
      fullPage: true,
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    'Browser smoke passed: fixed browser rules, standard New game, moves, navigation, undo, capture details, x-ray support, promotion, bot, persistence, record selection and paste, mobile layout.',
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
