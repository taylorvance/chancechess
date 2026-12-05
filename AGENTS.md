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
by the UI and `scripts/experiment.ts`. Preserve seeded replay compatibility when
changing engine behavior; version the record format if existing records would
resolve differently. Never infer final balance from the simple heuristic bot.

Run `npm run verify` for lint, tests, and build; `npm run smoke` checks production
browser behavior and subpath hosting. Use Devhost for persistent preview servers.

Put answers to questions asked during implementation in the final response; do
not rely on progress updates. Keep the playable UI functional: no unrequested
hero, taglines, or promotional labels; keep New game visible and promotion on-board.

The three strength models are an ongoing experiment, not a fresh question awaiting
the user. See SPEC.md for active rule trials, unresolved draw handling, and deferred
PGN/Lichess work. Missing selfDefense/xraySupport flags in old records mean false;
never retroactively apply new trial defaults to recorded games.

X-ray support requires each intervening friendly piece to influence the same target;
a pawn on a file blocks rear sliders, while an adjacent diagonal pawn can join a
battery. New records use version 2; replay version 1 with its original unrestricted
friendly x-ray behavior. Never silently upgrade existing histories or saves.
