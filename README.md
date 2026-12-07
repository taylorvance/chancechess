# Chance Chess

Experimental chess with probabilistic captures and overlapping influence.
Formerly Vibe Chess; see [SPEC.md](SPEC.md) for the design, alternatives, and research.

Playable React/TypeScript first draft. Play against Fairy-Stockfish by default,
with local two-player play, capture previews, tunable probability settings, and
seeded replay records.
Spun out of [Idealog](../idealog/specs/vibe-chess.md); SPEC.md owns the evolving
design, including its original gridless, real-time direction.

## Development

Use Node 22.12+ and npm. `npm ci` installs dependencies; `npm run verify` runs
lint, engine tests, and the production build. Shared ESLint/TypeScript/Prettier
conventions and branding come from published tv-shared packages.

Use the registered Devhost server when available. This app's command is
`npm run dev -- --port 4831 --strictPort`; allow host `tvmini`. An unregistered
checkout can run `npm run dev` directly. No backend or environment secrets needed.

`npm run smoke` builds and checks the production app with Playwright under a
Pages-style subpath, including mobile overflow, moves, capture previews,
promotion, bot play, copy/paste, and replay. Install its browser once with
`npx playwright install chromium` if needed. It closes its temporary server and
browser afterward; screenshots and a copied record go to the OS temp folder.

## Play and inspect

Open the rules with the question mark beside Settings. Flip the board alongside
the replay arrows below it.

Appearance in Settings cycles through System, Light, and Dark. It defaults to
System. Changes apply immediately and are saved in this browser.

Select a piece, then click a destination to move or attempt a capture immediately.
Odds appear on capture targets. A compact hint at the bottom of the odds panel explains
piece weights, the capture formula, and its actual A/D/k values.
In Piece exposure, the worked numbers identify the highest-chance attacker. Select Capture details in the side panel to see
a target’s contributors before attacking.
Select either side's pieces to inspect current exposure: enemy capturers with
individual capture odds, the highest chance, and friendly defenders. Compact icon/square
labels show each contribution, including the capturer's self bonus and its supporting pieces.
Contributor markers stay off the board, including during attacks. Exposure inspection
assumes the opponent moves in the current position, with no lookahead; it does
not predict danger after moving.
Selecting an enemy piece is inspection only unless it is an available capture
destination for your already-selected piece.
Failure spends the turn. Capture the king to win; check is ignored.
Captures use a brief piece lunge that lands on success or recoils on failure,
then briefly show the roll and success threshold in the odds panel.
The latest Miss badge stays on the attempted destination through the reply.
Board markers follow the replay position, and the move history keeps every outcome and roll.
Castling, en passant, and promotion follow the provisional spec.
Promotion choices appear on the board at the destination; choose a piece to
complete the move or cancel without spending a turn. No sidebar scrolling needed.
Pieces use Font Awesome SVG icons from `react-icons/fa6`, shared across the board,
promotion choices, and inspection panels; colors do not depend on platform fonts or emoji.

New game always uses the standard opening. Open probability settings with the
Settings gear. Seed and probability changes apply on a new game.
Use the player selector below the board to play as White or Black against the bot,
or to play locally. Changes apply immediately. Play for me delegates one turn.
Fresh browsers default to you as White against the bot and preserve saved preferences. Use record/FEN import for custom positions.
Strength uses weighted contributors
with a self bonus: each piece contributes `value^α`, with the capturer and target
receiving an additional `b × strength`. Defaults are α = 0.5, k = 2, king base
value = 1, and b = 0.5. Set b = 0 to remove the bonus; α = 0 makes base weights equal.
Browser play always includes target self-defense, separately from external defenders.
A lone pawn has 40% against an unsupported queen at α = ½ and k = 2.
Browser play also always includes friendly x-ray support. Sliding influence passes
through a friend only when that piece also influences the same target. Doubled
rooks support down a file; a pawn on that file blocks the battery. Enemies block it.
Movement never passes through blockers. Every contribution follows the piece's
own attack pattern.
Controls use touch-sized targets on phones; move rolls and contributor names are visible without tooltips.
Capture previews show the configured weighted contributors. En passant previews
use the landing square for influence and the captured pawn for self-defense. Arrow keys navigate board squares; Escape clears selection.

The collapsed How capture odds work guide in Settings explains the formula and
shows piece weights, α/k presets, and probability curves for pending settings.
Start a new game to apply changes. The CLI retains the self-defense/x-ray
switches and authored positions for experiments.
Reduced-motion preferences skip the attack animation. New game or replay navigation
cancels a pending attack without adding a move.

The game, replay position, and preferences automatically save in this browser
through tv-shared's project-scoped storage. Refresh and development hot updates
restore them, including recent Miss badges. Selection, capture previews, dialogs,
and success flashes are temporary.
Saved experiment settings retain their chosen multiplier; to try k = 2 in an existing browser,
open the Settings gear, choose Restore probability defaults, and Apply and start new game.
In development builds, Settings can clear this project’s saved game and
preferences and reload with defaults.
Start new game explicitly to reset the board; clearing browser storage also removes
the save. Saves are local to the browser and website origin.

Open Game record beside the move history to see the compact JSON. The text starts
selected so you can copy it or paste another record over it.
Import recomputes every turn using the current rules and seed, and lets you continue from a
prior position. First/back/forward/latest buttons below the board step through history;
Outside the board, form fields, and dialogs, ←/→ step through moves and
↑/↓ or Home/End jump to the start/latest position. Arrow keys on the
board still move focus between squares. The chronological White/Black move list stays
at the top of the sidebar during review and highlights the selected move. Moves
use algebraic notation without check markers; failed captures retain their attempted notation and show “missed”
with the odds and roll. Continue from here explicitly replaces later history.
Undo restores the random state, so retrying reproduces its roll.

Records are JSON, **not PGN**: initial FEN, seed, probability configuration,
and moves. Starting positions use standard FEN without new fields; this variant
ignores check restrictions. FEN alone does not capture probability settings or roll
history. All games and replays use the current engine. Rule changes may change
outcomes or invalidate saved records; there are no legacy rule implementations.
Browser restore and import always apply self-defense and x-ray support, even if
a record was exported with those experiment switches off.
The record text dialog accepts typed/pasted FEN;
a FEN starts a fresh game using the current experiment settings.

## Agent harness

The UI and CLI use the same pure engine in `src/game/engine.ts`. A record stores
initial FEN, seed, probability configuration, and legal moves.

```sh
npm run experiment -- --games 20 --max-plies 120 --seed baseline
npm run experiment -- --scenario commitment --games 50 --json
npm run experiment -- --inspect --self-defense --xray-support
npm run experiment -- --inspect --scenario battery --xray-support --json
npm run experiment -- --seed baseline --self-defense
npm run experiment -- --seed baseline --self-defense --xray-support
npm run experiment -- --games 1 --record /tmp/chance-record.json
npm run experiment -- --replay /tmp/chance-record.json
```

`--inspect` reports authored capture probes in identical positions with A/D totals,
odds, the playtest question, and what to observe. It runs no bot or random draws; `--json` exposes the same evidence for analysis. The five
focused cases cover commitment, formations, retries/retaliation, target resistance,
and x-ray batteries. Prompts are hypotheses to test, not balance conclusions.

Each selected scenario runs with the configured strength variables. Flags
`--alpha`, `--multiplier`, and `--king-value` vary the curve. `--self-bonus` sets
the direct participants’ bonus (default 0.5, range 0–2). `--record` saves the first
simulated game for browser import. `--self-defense` adds target strength;
`--xray-support` enables compatible support chains. Omit both for the
no-self-defense/no-x-ray configuration, still at k = 2. Use `--multiplier 1`
for the original attack multiplier. `--replay` also accepts browser exports under the current rules.
`--help` lists options. JSON reports include wins, unresolved games, capture
attempts, failures, casualties, material removed, and mean game length.

The browser and CLI use the same pinned Fairy-Stockfish classical engine, configured
for king capture without check restrictions. It assumes captures succeed; the local
rules engine alone resolves capture odds, failures, and wins. It replans from the
actual board each turn. No custom search or probability-aware evaluation is maintained.
The bot is an approximate playtest opponent, not evidence of final balance.

Browser loading is lazy, on a single Web Worker: about 1.18 MB uncompressed
(395 KB gzip), no neural network or special hosting headers. The build starts with
64 MiB of WASM memory and uses an 8 MiB search hash. Each search stops at 5,000
nodes or about 150 ms. Switching to local play releases the worker; changing
games or navigating cancels a pending request;
load/search failures are reported without substituting another bot. The CLI uses
the same assets in a Node worker. See [source, license, hashes, and due diligence](public/engine/SOURCE.md).
This is a third-party browser build with reviewed source changes, not an official
release or independently reproduced binary. `npm run smoke` checks its pinned hashes,
browser compatibility, lazy loading, cancellation and off-origin request behavior.

Engine assets stay committed, so normal installs/builds need no engine download or
compiler. `npm run engine:update -- <full-commit-sha>` fetches a specific packaging
revision and updates the files, integrity pin, and source links. Omitting the SHA
restores the current pin with hash verification. Updates still require source review
and `npm run verify` / `npm run smoke`; see the engine's SOURCE.md for the checklist.
The existing bot is enjoyable in playtesting despite assuming captures succeed;
probability-aware search is not needed for this draft.

Bot moves are not promised to repeat across runs/devices; capture outcomes and
replay remain deterministic for a given seed and recorded move sequence. Shared
seeds do not imply matched move histories between settings. Capped and immobile
games are **unresolved**, not adjudicated draws.
Use curated positions and replay to investigate trades; self-play win rates alone
cannot establish balance or fun. Repetition/no-progress rules remain undecided.
Weighted contributors with a self bonus is the selected strength formula; its
parameters remain tunable.

## GitHub Pages

`npm run build` produces a standalone `dist/` with relative assets, suitable for a
custom domain or a repository subdirectory. No client-side router is required.
The CI and Deploy workflows use `tv-shared` reusable workflows
at `v1`. CI installs Chromium and runs the production browser smoke checks in
addition to lint and tests. Deploy runs on pushes to `main` or manually. Enable
GitHub Actions as the Pages source;
nothing is published by local development. For a separate website repository,
copy the contents of `dist/` into its chosen subdirectory instead.
