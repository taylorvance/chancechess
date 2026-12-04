# Vibe Chess

Experimental chess with probabilistic captures and overlapping influence.
Working title; see [SPEC.md](SPEC.md) for the design, alternatives, and research.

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
Failure spends the turn. Capture the king to win; check is ignored.
Capture results briefly flash green/red on the target and odds panel, with the
actual roll and success threshold; they remain available in the move record.
Castling, en passant, and promotion follow the provisional spec.

The experiment bench offers a standard opening, three contested positions, or a
custom FEN. Expand it below the board to adjust settings; the core desktop UI
sizes to the viewport. Start a new game to apply the starting position, seed, or probability
settings. Player mode takes effect immediately. Equal strength is the initial
baseline; weighted models use α = 0.5, k = 1, and king base value = 1 by default.
The influence overlay shows **counts** for white/black, while capture previews show
the configured weighted contributors. En passant previews use the captured
pawn's square. Arrow keys navigate board squares; Escape clears selection.

Export a JSON record to retain a game. Import it to step through every turn,
including original rolls, or continue from a prior position. Undo restores the
random state, so retrying the same action reproduces its roll. Refresh starts a
fresh game; export anything you want to keep.

## Agent harness

The UI and CLI use the same pure engine in `src/game/engine.ts`. A record stores
its version, initial FEN, seed, probability configuration, and legal moves.

```sh
npm run experiment -- --games 20 --max-plies 120 --seed baseline
npm run experiment -- --scenario commitment --games 50 --json
npm run experiment -- --games 1 --record /tmp/vibe-record.json
npm run experiment -- --replay /tmp/vibe-record.json
```

All three models run on each selected scenario with shared seed labels. Flags
`--alpha`, `--multiplier`, and `--king-value` vary the curve. `--record` saves the
first simulated game for browser import; `--replay` also accepts browser exports.
`--help` lists options. JSON reports include wins, unresolved games, capture
attempts, failures, casualties, material removed, and mean game length.

The bot uses a small expected-capture/exposure heuristic with seeded tie breaks.
Its choices diverge between models; shared seeds do not imply matched move
histories. Capped and immobile games are **unresolved**, not adjudicated draws.
Use curated positions and replay to investigate trades; self-play win rates alone
cannot establish balance or fun. Repetition/no-progress rules remain undecided.

## GitHub Pages

`npm run build` produces a standalone `dist/` with relative assets, suitable for a
custom domain or a repository subdirectory. No client-side router is required.
The CI and manually triggered Deploy workflows use `tv-shared` reusable workflows
at `v1`. Enable GitHub Actions as the Pages source and run Deploy when ready;
nothing is published by local development. For a separate website repository,
copy the contents of `dist/` into its chosen subdirectory instead.
