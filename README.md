# Chance Chess

Experimental chess with probabilistic captures and overlapping influence.
Formerly Vibe Chess; see [SPEC.md](SPEC.md) for the design, alternatives, and research.

Playable React/TypeScript first draft. Play against Fairy-Stockfish by default,
with local two-player play, capture previews, a CLI probability harness, and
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
Percentages mark available captures. The status below the board shows whose turn it is. A gold badge on the selected piece shows the highest incoming capture odds, and matching borders mark all attackers tied at those odds. Piece exposure identifies the attacker and capture notation. With nothing selected, only the king of the side to
move gets a threat warning.
Expand Piece exposure to see all enemy capturers and friendly defenders, or use
Capture details to inspect an available target before attacking. A compact hint
explains piece weights, the capture formula, and its actual A/D/k values. In Piece
exposure, the worked numbers use the highest-chance attacker.
Selecting an enemy piece is inspection only unless it is an available capture
destination for your already-selected piece.
Failure spends the turn. Capture the king to win. Check is ignored.
**Claim draw** appears when the side to move can claim a third occurrence of
the current position. Five occurrences draw automatically. Misses add no
occurrences.
Captures use a brief piece lunge that lands on success or recoils on failure,
then show the roll and success threshold in the odds panel. The result stays
with the displayed turn. Inspect a move or threat to hide it temporarily, or
choose Dismiss to hide it until you revisit the turn. Select a capture in move
history to see its result again.
The Miss badge stays on the attempted destination until the opponent's reply.
Board markers follow the replay position, and the move history keeps every outcome.
Castling, en passant, and promotion follow the provisional spec.
Promotion choices appear on the board at the destination; choose a piece to
complete the move or cancel without spending a turn. No sidebar scrolling needed.
Pieces use Font Awesome SVG icons from `react-icons/fa6`, shared across the board,
promotion choices, and inspection panels; colors do not depend on platform fonts or emoji.

New game always uses the standard opening and standard probability weights.
Settings shows the current seed. Leave the seed field blank for a fresh
eight-character hex seed on each new game or FEN import. Enter a seed to reuse
it until you clear the field.
Use the player selector below the board to play as White or Black against the bot,
or to play locally. Changes apply immediately. Play for me delegates one turn.
Fresh browsers default to you as White against the bot and preserve saved preferences. Use record/FEN import for custom positions.
Strength uses weighted contributors
with a self bonus: each piece contributes `value^α`, with the capturer and target
receiving an additional `b × strength`. Defaults are α = 0.5, k = 2, king base
value = 1, and b = 1.5. In the CLI, b = 0 removes the bonus and α = 0 makes base weights equal.
Browser play always includes target self-defense, separately from external defenders.
A lone pawn has 40% against an unsupported queen at α = ½ and k = 2.
Browser play also always includes friendly x-ray support. Sliding influence passes
through a friend only when that piece also influences the same target. Doubled
rooks support down a file; a pawn on that file blocks the battery. Enemies block it.
Movement never passes through blockers. Every contribution follows the piece's
own attack pattern.
Controls use touch-sized targets on phones, and contributor names are visible without tooltips.
Capture previews show the configured weighted contributors. En passant previews
use the landing square for influence and the captured pawn for self-defense. Escape clears selection.

The collapsed How capture odds work guide in How to play explains the formula and
shows the current game’s piece weights and probability curve.
The CLI retains tuning flags, self-defense and x-ray switches, and authored
positions for experiments.
Reduced-motion preferences skip the attack animation. New game or replay navigation
cancels a pending attack without adding a move.

The game, replay position, and preferences automatically save in this browser
through tv-shared's project-scoped storage. Refresh and development hot updates
restore them, including the Miss badge for a displayed missed turn. Selection,
capture previews, dialogs, and result dismissals are temporary.
In development builds, Settings can clear this project’s saved game and
preferences and reload with defaults.
Start new game explicitly to reset the board; clearing browser storage also removes
the save. Saves are local to the browser and website origin.

Open Game record beside the move history to see the Chance Chess PGN. The text starts
selected so you can copy it or paste another record over it.
Import recomputes every turn using the current rules and seed, and lets you continue from a
prior position. First/back/forward/latest buttons below the board step through history;
Use ←/→ to step through moves and ↑/↓ to jump to the start/latest position
from anywhere in the play view. Home/End also work from the move
list and replay controls. The chronological White/Black move list stays
at the top of the sidebar during review and highlights the selected move. On
phones it scrolls horizontally on a single line. Moves
use algebraic notation without check markers. Captures use `x`, and failed
captures appear in red with a trailing `~`. Continue from here explicitly replaces later history.
Undo restores the random state, so retrying reproduces its roll.

The microscope beside the replay arrows opens Analysis from the displayed
position. The move record stays visible alongside the hypothetical line. Click
a recorded move to revisit it or start a new line there. Play either side and
use the arrows to step through the selected line, including the recorded moves
that led to the variation. Captures succeed by default. **Miss next capture** forces one miss and
switches off after the attempt. Quiet moves leave it on. Odds and contributors
still reflect Chance Chess rules. Tap the microscope again to return to the
original position and discard the temporary line. Analysis uses no rolls.

A failed capture in PGN has a `~` suffix (`Qxc5~`) and still spends a turn.
A `Seed` tag lets import regenerate rolls and flag an outcome mismatch. Remove
that tag to import the written outcomes with unknown rolls. On a seedless import,
new captures use the seed entered in Settings or a fresh seed if the field is blank.
The imported history spends no rolls, and imports leave the seed field as entered. Import checks move legality either way.
The record dialog also accepts JSON and starting FEN. FEN starts a fresh game
with standard weights. PGN and JSON retain recorded weights. Browser restore
and JSON import enable self-defense and x-ray support. Browser PGN imports require
both rules because they can affect the recorded outcomes. See [the PGN format](SPEC.md#chance-chess-pgn).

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
the direct participants’ bonus (default 1.5, range 0–2). `--record` saves the first
simulated game for browser import. `--self-defense` adds target strength;
`--xray-support` enables compatible support chains. Omit both for the
no-self-defense/no-x-ray configuration, still at k = 2. Use `--multiplier 1`
for the original attack multiplier. `--replay` also accepts browser exports under the current rules.
`--help` lists options. JSON reports include wins, repetition draws, unresolved games, capture
attempts, failures, casualties, material removed, and mean game length.

The browser and CLI use the same pinned Fairy-Stockfish classical engine, configured
for king capture without check restrictions. Fairy assumes captures succeed while
searching. The adapter checks the suggested move against the game's actual odds
and the opponent's immediate reply. It considers alternatives when a king is at
risk or an attempted capture looks costly, weighing both the hit and miss.
Before playing a quiet move, it also checks whether an enemy capture next to
the king could leave it without a safe reply. Only played moves roll for an outcome.
The bot is an approximate playtest opponent, not evidence of final balance.

Browser loading is lazy, on a single Web Worker: about 1.18 MB uncompressed
(395 KB gzip), no neural network or special hosting headers. The build starts with
64 MiB of WASM memory and uses an 8 MiB search hash. The initial search is limited
to 5,000 nodes or about 150 ms. Each of the two checks can request one short
search among close alternatives, limited to 1,800 nodes or about 55 ms each.
Switching to local play releases the worker; changing
games or navigating cancels a pending request;
load/search failures let you play the stalled turn yourself or retry with Play for me. The CLI uses
the same assets in a Node worker. See [source, license, hashes, and due diligence](public/engine/SOURCE.md).
This is a third-party browser build with reviewed source changes, not an official
release or independently reproduced binary. `npm run smoke` checks its pinned hashes,
browser compatibility, lazy loading, cancellation and off-origin request behavior.

Engine assets stay committed, so normal installs/builds need no engine download or
compiler. `npm run engine:update -- <full-commit-sha>` fetches a specific packaging
revision and updates the files, integrity pin, and source links. Omitting the SHA
restores the current pin with hash verification. Updates still require source review
and `npm run verify` / `npm run smoke`; see the engine's SOURCE.md for the checklist.

Bot moves are not promised to repeat across runs/devices; capture outcomes and
replay remain deterministic for a given seed and recorded move sequence. Shared
seeds do not imply matched move histories between settings. Capped and immobile
games remain **unresolved**.
Use curated positions and replay to investigate trades; self-play win rates alone
cannot establish balance or fun. A no-progress rule remains undecided.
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
