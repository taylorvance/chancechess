import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from 'playwright';

// A one-shot production check, mounted under a Pages-style subdirectory.
// The temporary HTTP server and browser close before this command exits.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const base = '/vibe-chess/';
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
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
  const openSettings = async () => {
    if (!(await page.locator('.settings-dialog').isVisible()))
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
  };
  const closeSettings = async () => {
    if (await page.locator('.settings-dialog').isVisible())
      await page
        .getByRole('button', { name: 'Close settings', exact: true })
        .click();
  };
  const startGame = async () => {
    if (await page.locator('.settings-dialog').isVisible())
      await page
        .getByRole('button', { name: 'Apply and start new game', exact: true })
        .click();
    else
      await page.getByRole('button', { name: 'New game', exact: true }).click();
  };
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.message));
  const url = `http://127.0.0.1:${server.address().port}${base}`;
  await page.goto(url);
  await page.getByRole('link', { name: 'chance chess', exact: true }).waitFor();
  assert.equal(await page.locator('.square').count(), 64);
  assert.equal(
    await page
      .getByRole('button', { name: 'New game', exact: true })
      .isVisible(),
    true,
  );
  assert.equal(await page.locator('h1, .prototype, .header-note').count(), 0);
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(viewport);
    const core = await page.locator('.replay-bar').boundingBox();
    assert.ok(
      core.y + core.height <= viewport.height,
      `Core controls fit ${viewport.width}×${viewport.height}: ${JSON.stringify(core)}`,
    );
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-desktop.png'),
    fullPage: true,
  });
  await closeSettings();
  await page
    .getByRole('button', { name: 'e2 white pawn', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', { name: 'e4 empty, available move', exact: true })
    .click();
  assert.match(await page.locator('.turn-status').innerText(), /Black to move/);
  assert.equal(
    await page.locator('.history-move[aria-current="step"]').innerText(),
    'e4',
  );
  await page.getByRole('button', { name: 'First turn', exact: true }).click();
  assert.equal(await page.locator('.move-log li').count(), 1);
  assert.equal(await page.locator('.history-move[aria-current]').count(), 0);
  assert.equal(
    await page
      .getByRole('button', { name: 'Previous turn', exact: true })
      .isDisabled(),
    true,
  );
  await page.getByRole('button', { name: 'Latest turn', exact: true }).click();
  assert.equal(
    await page
      .getByRole('button', { name: 'Next turn', exact: true })
      .isDisabled(),
    true,
  );
  await page.keyboard.press('ArrowLeft');
  assert.equal(
    await page.getByLabel('Replay turn', { exact: true }).inputValue(),
    '0',
  );
  await page.keyboard.press('ArrowRight');
  assert.equal(
    await page.getByLabel('Replay turn', { exact: true }).inputValue(),
    '1',
  );
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  assert.equal(
    await page.getByLabel('Replay turn', { exact: true }).inputValue(),
    '1',
  );

  await page.getByRole('button', { name: '↶ Undo', exact: true }).click();
  assert.match(await page.locator('.turn-status').innerText(), /White to move/);
  await openSettings();
  assert.equal(
    await page.getByLabel('Attack multiplier k', { exact: true }).inputValue(),
    '2',
  );
  // Keep the established capture/replay fixtures at their explicit k = 1.
  await page.getByLabel('Attack multiplier k', { exact: true }).fill('1');
  assert.equal(
    await page
      .getByRole('checkbox', { name: 'Target self-defense', exact: true })
      .isChecked(),
    true,
  );
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'Target self-defense', exact: true })
    .uncheck();
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'X-ray support', exact: true })
    .uncheck();
  await openSettings();
  await page
    .getByLabel('Starting position', { exact: true })
    .selectOption('commitment');
  await openSettings();
  assert.equal(
    await page.getByLabel('Strength model', { exact: true }).count(),
    0,
  );
  const bonus = page.getByLabel('Self bonus b', { exact: true });
  assert.equal(await bonus.inputValue(), '0.5');
  await bonus.fill('0.7');
  assert.equal(await bonus.inputValue(), '0.7');
  await startGame();
  await closeSettings();
  await page
    .getByRole('button', { name: 'd5 black rook', exact: true })
    .click();
  assert.match(
    await page.locator('.decision-panel').innerText(),
    /black rook on d5/,
  );
  assert.match(await page.locator('.exposure-score').innerText(), /82%/);
  assert.equal(await page.locator('.threat-list li').count(), 3);
  assert.match(
    await page.locator('.threat-list li').first().innerText(),
    /queen · b3.*82%/s,
  );
  assert.equal(await page.locator('.square.threatening').count(), 0);
  assert.equal(await page.locator('.square.defending').count(), 0);
  assert.equal(await page.locator('.capture-legend').count(), 0);
  assert.equal(await page.locator('.square.supporting').count(), 0);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-exposure.png'),
    fullPage: true,
  });
  await closeSettings();
  await page
    .getByRole('button', { name: 'b3 white queen', exact: true })
    .click();
  await closeSettings();
  await page.getByLabel('Capture details', { exact: true }).selectOption('35');
  assert.match(await page.locator('.probability').innerText(), /82/);
  const hint = page.getByLabel('How weights affect odds', { exact: true });
  assert.match(
    await hint.innerText(),
    /Chance = kA \/ \(kA \+ D\), with k = 1/,
  );
  assert.match(await hint.innerText(), /Capturer × 1.7/);
  assert.match(await hint.innerText(), /A = 9.07 · D = 2.00 · k = 1/);
  assert.match(
    await hint.innerText(),
    /1 × 9.07 \/ \(1 × 9.07 \+ 2.00\) ≈ 81.9%/,
  );
  assert.equal(await page.locator('.decision-panel .odds-hint').count(), 1);
  assert.equal(
    await page.locator('.square.supporting, .square.defending').count(),
    0,
  );
  await page.getByLabel('Capture details', { exact: true }).selectOption('35');
  await page.getByLabel('Capture details', { exact: true }).blur();
  assert.match(await page.locator('.probability').innerText(), /82/);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-capture.png'),
    fullPage: true,
  });
  await openSettings();
  await page
    .getByLabel('Workbench capture', { exact: true })
    .selectOption({ label: 'queen b3 → d5' });
  assert.equal(
    await page.getByRole('table', { name: 'Capture model comparison' }).count(),
    0,
  );
  assert.match(await page.locator('.worked-formula').innerText(), /81.9%/);
  await page
    .locator('.math-workbench')
    .screenshot({ path: join(tmpdir(), 'chance-chess-workbench.png') });
  await closeSettings();
  await Promise.all([
    page.waitForFunction(
      () =>
        document.querySelector('.attacking-piece') &&
        document.querySelectorAll('.move-log li').length === 0,
    ),
    page
      .getByRole('button', {
        name: 'd5 black rook, capture 82 percent',
        exact: true,
      })
      .click(),
  ]);
  await page.locator('.attacking-piece').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.move-log li').count(), 1);
  assert.equal(
    await page.getByRole('button', { name: 'Attempt capture' }).count(),
    0,
  );
  assert.match(
    await page.locator('.probability.outcome-failure').innerText(),
    /Missed/,
  );
  assert.match(
    await page.locator('.decision-panel').innerText(),
    /Rolled 90.80 \/ 100; needed less than 81.93/,
  );
  assert.equal(
    await page.locator('.capture-failure .capture-badge').innerText(),
    'Miss',
  );
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-missed.png'),
    fullPage: true,
  });
  await page.locator('.capture-failure').waitFor({ state: 'hidden' });
  await closeSettings();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '↓ Export record', exact: true }).click(),
  ]);
  const exported = await readFile(await download.path(), 'utf8');
  const record = JSON.parse(exported);
  assert.equal(record.moves.length, 1);
  assert.equal('model' in record.config, false);
  assert.equal(record.config.selfBonus, 0.7);
  await writeFile(join(tmpdir(), 'chance-chess-browser-record.json'), exported);
  await closeSettings();
  await page.getByLabel('Show influence').check();
  await closeSettings();
  await page.getByRole('button', { name: 'Flip board', exact: true }).click();
  await page.reload();
  await page.getByRole('link', { name: 'chance chess', exact: true }).waitFor();
  assert.equal(await page.locator('.move-log li').count(), 1);
  assert.match(await page.locator('.turn-status').innerText(), /Black to move/);
  assert.equal(await page.getByLabel('Show influence').isChecked(), true);
  assert.match(
    await page.locator('.square').first().getAttribute('aria-label'),
    /^h1/,
  );
  assert.equal(await page.locator('.capture-badge').count(), 0);
  await openSettings();
  assert.equal(
    await page.getByLabel('Self bonus b', { exact: true }).inputValue(),
    '0.7',
  );
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await closeSettings();
  await page.getByRole('button', { name: 'Copy record', exact: true }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.deepEqual(JSON.parse(copied), record);
  await closeSettings();
  await page
    .getByRole('button', { name: 'Paste / type record', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Game record', exact: true });
  await dialog.getByRole('textbox').fill('invalid text');
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  await dialog.getByRole('alert').waitFor();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await dialog.getByRole('textbox').fill(copied);
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(
    await page.locator('.replay-bar>span:first-of-type').innerText(),
    '0 / 1',
  );
  await page.reload();
  await page.getByRole('link', { name: 'chance chess', exact: true }).waitFor();
  assert.equal(
    await page.locator('.replay-bar>span:first-of-type').innerText(),
    '0 / 1',
  );
  await openSettings();
  // Plain HTTP and denied clipboard permissions expose selectable text instead.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('denied');
        },
      },
    });
  });
  await closeSettings();
  await page.getByRole('button', { name: 'Copy record', exact: true }).click();
  await dialog.waitFor({ state: 'visible' });
  assert.deepEqual(
    JSON.parse(await dialog.getByRole('textbox').inputValue()),
    record,
  );
  await dialog
    .getByRole('button', { name: 'Close game record', exact: true })
    .click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'record.json',
    mimeType: 'application/json',
    buffer: Buffer.from(exported),
  });
  await closeSettings();
  await page
    .getByRole('button', { name: 'Next turn', exact: true })
    .waitFor({ state: 'visible' });
  await page.waitForFunction(
    () =>
      document.querySelector('.replay-bar>span:first-of-type')?.textContent ===
      '0 / 1',
  );
  await closeSettings();
  await page
    .getByRole('button', { name: 'b3 white queen', exact: true })
    .click();
  await page.locator('.exposure-summary').waitFor();
  assert.equal(await page.locator('.odds-tag').count(), 0);
  assert.equal(await page.locator('.move-dot').count(), 0);
  await closeSettings();
  await page.getByRole('button', { name: 'Next turn', exact: true }).click();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await closeSettings();
  await page
    .getByRole('button', { name: 'Previous turn', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', { name: 'Continue from here', exact: true })
    .click();
  await openSettings();
  await page.getByRole('button', { name: 'Let bot play this turn' }).click();
  await closeSettings();
  await page.locator('.move-log li').first().waitFor();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await openSettings();
  await page
    .getByLabel('Starting position', { exact: true })
    .selectOption('custom');
  await closeSettings();
  await page
    .getByRole('button', { name: 'Paste / type record', exact: true })
    .click();
  await dialog.getByRole('textbox').fill('7k/8/8/8/3q4/8/8/K2R4 w - - 0 1');
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  await dialog.waitFor({ state: 'hidden' });
  await closeSettings();
  await page
    .getByRole('button', { name: 'd1 white rook', exact: true })
    .waitFor();
  await openSettings();
  await page
    .getByLabel('Starting FEN', { exact: true })
    .fill('7k/8/8/8/3q4/8/8/K2R4 w - - 0 1');
  await startGame();
  await closeSettings();
  await page
    .getByRole('button', { name: 'd1 white rook', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', {
      name: 'd4 black queen, capture 100 percent',
      exact: true,
    })
    .focus();
  assert.equal(await page.locator('.probability').count(), 0);
  await page.getByLabel('Capture details', { exact: true }).selectOption('27');
  assert.match(await page.locator('.probability').innerText(), /100/);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await closeSettings();
  await page
    .getByRole('button', {
      name: 'd4 black queen, capture 100 percent',
      exact: true,
    })
    .click();
  await page.locator('.attacking-piece').waitFor({ state: 'hidden' });
  assert.match(
    await page.locator('.probability.outcome-success').innerText(),
    /Captured/,
  );
  assert.equal(
    await page.locator('.capture-success .capture-badge').innerText(),
    '✓',
  );
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-captured.png'),
    fullPage: true,
  });
  await openSettings();
  await page
    .getByLabel('Starting FEN', { exact: true })
    .fill('7k/P7/8/8/8/8/8/K7 w - - 0 1');
  await startGame();
  await page.setViewportSize({ width: 390, height: 844 });
  await closeSettings();
  await page.getByRole('button', { name: 'Flip board', exact: true }).click();
  await page.locator('.board-frame').scrollIntoViewIfNeeded();
  await closeSettings();
  await page
    .getByRole('button', { name: 'a7 white pawn', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', { name: 'a8 empty, available move', exact: true })
    .click();
  const promotionPopup = page.getByRole('dialog', {
    name: 'Choose promotion',
    exact: true,
  });
  await promotionPopup.waitFor({ state: 'visible' });
  assert.equal(await promotionPopup.locator('.promotion-choice').count(), 4);
  const boardBox = await page.locator('.board-frame').boundingBox();
  const popupBox = await promotionPopup.boundingBox();
  assert.ok(
    popupBox.x >= boardBox.x &&
      popupBox.x + popupBox.width <= boardBox.x + boardBox.width,
  );
  assert.ok(
    popupBox.y >= boardBox.y &&
      popupBox.y + popupBox.height <= boardBox.y + boardBox.height,
  );
  assert.ok(popupBox.y >= 0 && popupBox.y + popupBox.height <= 844);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-promotion-mobile.png'),
    fullPage: true,
  });
  await page.keyboard.press('Escape');
  await promotionPopup.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.move-log li').count(), 0);
  await closeSettings();
  await page
    .getByRole('button', { name: 'a8 empty, available move', exact: true })
    .click();
  await closeSettings();
  await page.getByRole('button', { name: 'Flip board', exact: true }).click();
  const flippedPopupBox = await promotionPopup.boundingBox();
  assert.ok(
    flippedPopupBox.y >= boardBox.y &&
      flippedPopupBox.y + flippedPopupBox.height <=
        boardBox.y + boardBox.height,
  );
  await promotionPopup
    .getByRole('button', { name: 'Cancel promotion', exact: true })
    .click();
  assert.equal(await page.locator('.move-log li').count(), 0);
  await closeSettings();
  await page
    .getByRole('button', { name: 'a8 empty, available move', exact: true })
    .click();
  await promotionPopup
    .getByRole('button', { name: 'Promote to knight', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', { name: 'a8 white knight', exact: true })
    .waitFor();
  assert.equal(await page.locator('.move-log li').count(), 1);
  await page.setViewportSize({ width: 1366, height: 768 });
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'Target self-defense', exact: true })
    .check();
  assert.match(
    await page.locator('.strength-note').innerText(),
    /self-defense off/,
  );
  await openSettings();
  await page
    .getByLabel('Starting FEN', { exact: true })
    .fill('7k/8/8/2p5/3Q4/8/8/K7 w - - 0 1');
  await startGame();
  await closeSettings();
  await page
    .getByRole('button', { name: 'd4 white queen', exact: true })
    .click();
  assert.match(await page.locator('.exposure-score').innerText(), /25%/);
  await page.getByText('TARGET SELF-DEFENSE', { exact: true }).waitFor();
  await closeSettings();
  await page.getByLabel('Capture details', { exact: true }).selectOption('34');
  assert.match(await page.locator('.probability').innerText(), /75/);
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-self-defense.png'),
    fullPage: true,
  });
  await closeSettings();
  await page
    .getByRole('button', {
      name: 'c5 black pawn, capture 75 percent',
      exact: true,
    })
    .click();
  await page.locator('.attacking-piece').waitFor({ state: 'hidden' });
  assert.match(await page.locator('.move-log').innerText(), /75%/);
  await page.reload();
  await page.getByRole('link', { name: 'chance chess', exact: true }).waitFor();
  assert.equal(await page.locator('.move-log li').count(), 1);
  assert.match(
    await page.locator('.strength-note').innerText(),
    /self-defense on/,
  );
  await openSettings();
  assert.equal(
    await page
      .getByRole('checkbox', { name: 'Target self-defense', exact: true })
      .isChecked(),
    true,
  );
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'Target self-defense', exact: true })
    .uncheck();
  await openSettings();
  await page
    .getByLabel('Starting position', { exact: true })
    .selectOption('custom');
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'X-ray support', exact: true })
    .check();
  await openSettings();
  await page
    .getByLabel('Starting FEN', { exact: true })
    .fill('3r3k/8/8/8/3R4/2P5/1Q6/B6K b - - 0 1');
  await startGame();
  await closeSettings();
  await page
    .getByRole('button', { name: 'd4 white rook', exact: true })
    .click();
  assert.match(await page.locator('.exposure-score').innerText(), /40%/);
  assert.equal(await page.locator('.square.supporting').count(), 0);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await closeSettings();
  await page
    .getByRole('button', { name: 'd8 black rook', exact: true })
    .click();
  await closeSettings();
  await page.getByLabel('Capture details', { exact: true }).selectOption('27');
  assert.match(
    await page.locator('.odds-hint').innerText(),
    /More A helps; more D resists/,
  );
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-xray.png'),
    fullPage: true,
  });
  // Reset during anticipation must cancel the queued move and its timer.
  await closeSettings();
  await Promise.all([
    page.locator('.attacking-piece').waitFor(),
    page
      .getByRole('button', {
        name: 'd4 white rook, capture 40 percent',
        exact: true,
      })
      .click(),
  ]);
  await startGame();
  await page.locator('.attacking-piece').waitFor({ state: 'hidden' });
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.move-log li').count(), 0);
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'X-ray support', exact: true })
    .uncheck();
  await openSettings();
  await page
    .getByLabel('Starting position', { exact: true })
    .selectOption('opening');
  await page.getByLabel('Players', { exact: true }).selectOption('bot');
  await startGame();
  await closeSettings();
  await page
    .getByRole('button', { name: 'e2 white pawn', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', { name: 'e4 empty, available move', exact: true })
    .click();
  await page.waitForFunction(
    () => document.querySelectorAll('.move-log li').length === 2,
  );
  assert.match(await page.locator('.turn-status').innerText(), /White to move/);
  await closeSettings();
  await page.getByLabel('Show influence').check();
  assert.equal(await page.locator('.influence-count').count(), 64);
  await page.setViewportSize({ width: 390, height: 844 });
  await closeSettings();
  await page
    .getByRole('button', { name: 'e4 white pawn', exact: true })
    .click();
  await page.locator('.exposure-summary').waitFor();
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-mobile.png'),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
    false,
  );
  // The reported position uses corrected support directly, including after refresh.
  await page.setViewportSize({ width: 1366, height: 768 });
  if (
    !(await page
      .getByRole('checkbox', { name: 'Target self-defense', exact: true })
      .isVisible())
  ) {
    await openSettings();
  }
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'Target self-defense', exact: true })
    .check();
  await openSettings();
  await page
    .getByRole('checkbox', { name: 'X-ray support', exact: true })
    .check();
  await openSettings();
  await page.getByLabel('Strength exponent α', { exact: true }).fill('0');
  await page.getByLabel('Self bonus b', { exact: true }).fill('0');
  await closeSettings();
  await page
    .getByRole('button', { name: 'Paste / type record', exact: true })
    .click();
  await dialog
    .getByRole('textbox')
    .fill('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 4');
  await dialog
    .getByRole('button', { name: 'Load record', exact: true })
    .click();
  await dialog.waitFor({ state: 'hidden' });
  await closeSettings();
  await page
    .getByRole('button', { name: 'd8 black queen', exact: true })
    .click();
  await closeSettings();
  await page.getByLabel('Capture details', { exact: true }).selectOption('35');
  assert.match(await page.locator('.probability').innerText(), /50/);
  assert.equal(await page.locator('.square.defending').count(), 0);
  await closeSettings();
  const [currentDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '↓ Export record', exact: true }).click(),
  ]);
  const currentRecord = JSON.parse(
    await readFile(await currentDownload.path(), 'utf8'),
  );
  assert.equal('version' in currentRecord, false);
  await page.reload();
  await closeSettings();
  await page
    .getByRole('button', { name: 'd8 black queen', exact: true })
    .click();
  await closeSettings();
  await page
    .getByRole('button', {
      name: 'd5 white pawn, capture 50 percent',
      exact: true,
    })
    .waitFor();
  const touchPage = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await touchPage.goto(url);
  for (const name of [
    'Settings',
    'Flip board',
    'First turn',
    'Previous turn',
    'Next turn',
    'Latest turn',
  ]) {
    const box = await touchPage
      .getByRole('button', { name, exact: true })
      .boundingBox();
    assert.ok(
      box && box.width >= 44 && box.height >= 44,
      name + ' has a touch-sized target',
    );
  }
  const replayBox = await touchPage
    .getByLabel('Replay turn', { exact: true })
    .boundingBox();
  assert.ok(replayBox && replayBox.height >= 44);

  await touchPage
    .getByRole('button', { name: 'Paste / type record', exact: true })
    .tap();
  const touchDialog = touchPage.getByRole('dialog', {
    name: 'Game record',
    exact: true,
  });
  assert.ok(
    Number.parseFloat(
      await touchDialog
        .getByRole('textbox')
        .evaluate(
          (el) => el.ownerDocument.defaultView.getComputedStyle(el).fontSize,
        ),
    ) >= 16,
  );
  await touchDialog.getByRole('textbox').fill(JSON.stringify(currentRecord));
  await touchDialog
    .getByRole('button', { name: 'Load record', exact: true })
    .tap();
  await touchPage
    .getByRole('button', { name: 'd5 white pawn', exact: true })
    .tap();
  const touchExposure = touchPage.locator('.exposure-summary');
  const touchHint = touchExposure.getByLabel('How weights affect odds', {
    exact: true,
  });
  await touchHint.waitFor();
  assert.equal(await touchExposure.locator('.odds-hint').count(), 1);
  assert.equal(
    await touchExposure.locator('.threat-list .odds-hint').count(),
    0,
  );
  assert.match(await touchHint.innerText(), /Piece weight = value\^0/);
  assert.match(await touchHint.innerText(), /Highest chance: queen d8/);
  assert.match(await touchHint.innerText(), /A = 1.00 · D = 1.00 · k = 1/);
  assert.match(
    await touchHint.innerText(),
    /1 × 1.00 \/ \(1 × 1.00 \+ 1.00\) ≈ 50.0%/,
  );
  assert.ok((await touchHint.boundingBox()).height < 240);
  await touchExposure.screenshot({
    path: join(tmpdir(), 'chance-chess-touch-exposure.png'),
  });
  assert.equal(await touchPage.locator('.move-log li').count(), 0);
  await touchPage
    .getByRole('button', { name: 'd8 black queen', exact: true })
    .tap();
  await touchPage
    .getByLabel('Capture details', { exact: true })
    .selectOption('35');
  await touchPage.getByLabel('Capture details', { exact: true }).blur();
  assert.match(await touchPage.locator('.probability').innerText(), /50/);
  assert.equal(await touchPage.locator('.move-log li').count(), 0);
  await touchPage.screenshot({
    path: join(tmpdir(), 'chance-chess-touch-details.png'),
    fullPage: true,
  });
  await closeSettings();
  await Promise.all([
    touchPage.locator('.attacking-piece').waitFor(),
    touchPage
      .getByRole('button', {
        name: 'd5 white pawn, capture 50 percent',
        exact: true,
      })
      .tap(),
  ]);
  assert.equal(
    await touchPage
      .locator('.square.supporting, .square.defending, .square.threatening')
      .count(),
    0,
  );
  await touchPage.locator('.attacking-piece').waitFor({ state: 'hidden' });
  assert.equal(await touchPage.locator('.move-log li').count(), 1);
  assert.match(
    await touchPage.locator('.move-log li').first().innerText(),
    /Roll [0-9.]+; needs < [0-9.]+/,
  );
  await touchPage.getByRole('button', { name: 'Settings', exact: true }).tap();
  const touchFen = touchPage.getByLabel('Starting FEN', { exact: true });
  assert.ok(
    Number.parseFloat(
      await touchFen.evaluate(
        (el) => el.ownerDocument.defaultView.getComputedStyle(el).fontSize,
      ),
    ) >= 16,
  );
  await touchPage
    .getByRole('button', { name: 'Close settings', exact: true })
    .tap();
  await touchPage.screenshot({
    path: join(tmpdir(), 'chance-chess-touch-controls.png'),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await openSettings();
  assert.equal(
    await page.getByLabel('Attack multiplier k', { exact: true }).inputValue(),
    '1',
  );
  await page
    .getByRole('button', { name: 'Restore probability defaults', exact: true })
    .click();
  assert.equal(
    await page.getByLabel('Attack multiplier k', { exact: true }).inputValue(),
    '2',
  );
  await page.screenshot({
    path: join(tmpdir(), 'chance-chess-settings-mobile.png'),
  });
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector('.settings-dialog').scrollWidth >
        document.querySelector('.settings-dialog').clientWidth,
    ),
    false,
  );
  await startGame();
  await page.reload();
  await openSettings();
  assert.equal(
    await page.getByLabel('Attack multiplier k', { exact: true }).inputValue(),
    '2',
  );
  await page.keyboard.press('Escape');
  await page.locator('.settings-dialog').waitFor({ state: 'hidden' });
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
  await touchPage.close();
  assert.deepEqual(errors, []);
  console.log(
    'Persistence, clipboard copy/fallback, pasted JSON/FEN, invalid text, and refresh during replay passed.',
  );
  console.log(
    'Browser smoke passed: subpath assets, moves, undo, capture previews, export/import, replay, promotion, bot, influence, mobile overflow.',
  );
  console.log(`Screenshots and browser record: ${tmpdir()}/chance-chess-*`);
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
