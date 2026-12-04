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
