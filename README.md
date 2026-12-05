# Chance Chess

Experimental chess with probabilistic captures and overlapping influence.
Formerly Vibe Chess; see [SPEC.md](SPEC.md) for the design, alternatives, and research.

Playable React/TypeScript first draft. Local two-player play, an optional simple
bot, capture previews, tunable probability settings, and seeded replay records.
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
promotion, bot play, import/export, and replay. Install its browser once with
`npx playwright install chromium` if needed. It closes its temporary server and
browser afterward; screenshots and an exported record go to the OS temp folder.

## Play and inspect

Select a piece, then click a destination to move or attempt a capture immediately.
Odds appear on capture targets; hover or focus one to inspect its contributors.
Select either side's pieces to inspect current exposure: enemy capturers with
individual capture odds, the highest chance, and friendly defenders. Red markers
show threats; green markers show defenders. This assumes the opponent moves in
the current position, with no lookahead; it does not predict danger after moving.
Selecting an enemy piece is inspection only unless it is an available capture
destination for your already-selected piece.
Failure spends the turn. Capture the king to win; check is ignored.
Captures use a brief piece lunge that lands on success or recoils on failure,
then results flash green/red on the target and odds panel, with the
actual random sample and success threshold; they remain available in the move record.
Castling, en passant, and promotion follow the provisional spec.
Promotion choices appear on the board at the destination; choose a piece to
complete the move or cancel without spending a turn. No sidebar scrolling needed.
Pieces use local flat SVG artwork so their shapes and colors do not depend on
platform fonts or emoji rendering.

Experiment settings offers a standard opening, five focused playtest positions, or a
custom FEN. Expand it below the board; New game stays in the main header. The core desktop UI
sizes to the viewport. Start a new game to apply the starting position, seed, or probability
settings. Player mode takes effect immediately. Equal strength is the initial
baseline; weighted models use α = 0.5, k = 1, and king base value = 1 by default.
New browser games enable the self-defense trial: the target adds `value^α` to D
in every model, separately from external defenders. A lone pawn then has 25%
against an unsupported queen at α = ½. Toggle Target self-defense in the bench
and start a new game to compare; existing games keep their original rules.
New browser games also enable friendly x-ray support. Sliding influence passes
through a friend only when that piece also influences the same target. Doubled
rooks support down a file; a pawn on that file blocks the battery. Enemies block it.
Movement never passes through blockers. Every contribution follows the piece's
own attack pattern. Settings can restore the old first-blocker baseline.
The influence overlay shows **counts** for white/black, while capture previews show
the configured weighted contributors. En passant previews use the captured
pawn's square. Arrow keys navigate board squares; Escape clears selection.

The math workbench inside Experiment settings previews pending settings against
captures on the **current board** without changing play or consuming randomness.
It shows the three stages (influence, strength, probability), piece weights,
α/k presets, attack/defense ratio curves, all three models side by side, and a
worked formula with named contributors. Start a new game to apply settings.
Each starting position has an authored question and observation prompt shared
with the harness. Choose a focused position and start a game to explore it;
inspect retaliation after successful captures as well as the original odds.
Reduced-motion preferences skip the attack animation. New game or replay navigation
cancels a pending attack without adding a move.
The original browser storage namespace and default seeds remain for compatibility.

The game, replay position, and preferences automatically save in this browser
through tv-shared's project-scoped storage. Refresh and development hot updates
restore them. Selection, hover previews, dialogs, and capture flashes are temporary.
Start new game explicitly to reset the board; clearing browser storage also removes
the save. Saves are local to the browser and website origin.

Use Copy record or Paste / type record beside the move history to transfer games
without files; file import/export remains available. If clipboard access is blocked
(such as plain HTTP on Devhost), Copy record opens selectable text for manual copy.
Import replays every turn, including original rolls, and lets you continue from a
prior position. Undo restores the random state, so retrying reproduces its roll.

New records are version 2 JSON, **not PGN**: initial FEN, seed, probability configuration,
and moves. Starting positions use standard FEN without new fields; this variant
ignores check restrictions. FEN alone does not capture probability settings or roll
history. Version 1 imports and saved games retain their original x-ray behavior and rolls.
When an old game uses x-ray support, **Restart this position with corrected support**
starts a version 2 game at the viewed position, keeping its side to move, castling,
and en passant rights; history and random sequence restart from the recorded seed.
Both the record text dialog and Starting FEN field accept typed/pasted FEN;
a FEN starts a fresh game using the current experiment settings.

## Agent harness

The UI and CLI use the same pure engine in `src/game/engine.ts`. A record stores
its version, initial FEN, seed, probability configuration, and legal moves.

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

`--inspect` compares authored capture probes in identical positions across all
models, with A/D totals, odds, the playtest question, and what to observe. It runs
no bot or random draws; `--json` exposes the same evidence for analysis. The five
focused cases cover commitment, formations, retries/retaliation, target resistance,
and x-ray batteries. Prompts are hypotheses to test, not balance conclusions.

All three models run on each selected scenario with shared seed labels. Flags
`--alpha`, `--multiplier`, and `--king-value` vary the curve. `--record` saves the
first simulated game for browser import. `--self-defense` adds target strength;
`--xray-support` enables compatible support chains. Omit both for the
original baseline. `--replay` also accepts browser exports. Older version 1
records without these flags reproduce their original rules and rolls.
`--help` lists options. JSON reports include wins, unresolved games, capture
attempts, failures, casualties, material removed, and mean game length.

The bot uses a small expected-capture/exposure heuristic with seeded tie breaks.
Its choices diverge between models; shared seeds do not imply matched move
histories. Capped and immobile games are **unresolved**, not adjudicated draws.
Use curated positions and replay to investigate trades; self-play win rates alone
cannot establish balance or fun. Repetition/no-progress rules remain undecided.
The three probability models remain under trial; no final model has been selected.

## GitHub Pages

`npm run build` produces a standalone `dist/` with relative assets, suitable for a
custom domain or a repository subdirectory. No client-side router is required.
The CI and manually triggered Deploy workflows use `tv-shared` reusable workflows
at `v1`. Enable GitHub Actions as the Pages source and run Deploy when ready;
nothing is published by local development. For a separate website repository,
copy the contents of `dist/` into its chosen subdirectory instead.
