# Agent guidance

Read README.md and SPEC.md first. Keep SPEC.md current as the design develops;
the Idealog brief is a frozen handoff snapshot.

Preserve the distinction between agreed direction, provisional rules, and
experiments. Do not turn unresolved choices into requirements. Keep the original
gridless, real-time, fuzzy-influence vision visible alongside the current
turn-based experiment.

Keep docs and updates concise. During design discussion, ask focused questions
and give recommendations; do not implement unrequested mechanics. Probability
and strength settings should be easy to vary when implementation begins.

The first draft is React/TypeScript with a pure rules engine in `src/game` shared
by the UI and `scripts/experiment.ts`. All games and replays use the current engine;
do not retain old rule implementations, migrations, or record-version branches.
Rule changes may change or invalidate saved records. Keep seeded replay deterministic
within the current rules. Never infer final balance from the approximate Fairy-Stockfish bot.
Keep AI to the pinned external engine adapter and its selective checks for
king danger, captures beside the king, and unfavorable trades. Further search
requires an explicit request. See public/engine/SOURCE.md
for provenance, license, integrity hashes, and review limits.

Run `npm run verify` for lint, tests, and build; `npm run smoke` checks production
browser behavior and subpath hosting. Use Devhost for persistent preview servers.

Put answers to questions asked during implementation in the final response; do
not rely on progress updates. Keep the playable UI functional: no unrequested
hero, taglines, or promotional labels; keep New game visible and promotion on-board.
Piece exposure must work on tap with one compact weights/formula hint at the bottom; do not switch inspection on hover or focus or repeat formula cards per attacker.
Keep play copy minimal: no routine selection/move instructions, idle inspection card, or repeated rules outside How to play.
Keep information visible without tooltips and phone controls at least 44px; preserve the board’s square grid.

Strength uses weighted contributors with a self bonus. New browser games and FEN
imports use standard weights (α = 0.5, k = 2, king value = 1, b = 1.5). Keep weight
tuning in the CLI and preserve recorded weights for PGN and JSON replays. See SPEC.md for
active rule trials, repetition draws and unresolved no-progress handling, and the PGN format and deferred Lichess work.
Browser play always uses self-defense and x-ray support, including restore/import.
Fresh browsers default to White versus the bot; preserve saved player preferences.
New game uses the standard opening; custom positions use FEN/record import.
Keep the CLI experiment switches; do not restore browser toggles or position presets.

X-ray support requires each intervening friendly piece to influence the same target;
a pawn on a file blocks rear sliders, while an adjacent diagonal pawn can join a
battery.
