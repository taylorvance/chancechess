# Chance Chess

Working name: Chance Chess, formerly Vibe Chess. The current grid/turn-based
experiment remains distinct from the original gridless, real-time vision with
fuzzy influence; that direction remains deferred rather than ruled out.

## Snapshot

Turn-based chess with probabilistic captures. Build overlapping influence to
improve attack odds or protect pieces; committing a stronger attacker may buy
better odds at the cost of exposing it to retaliation.

## Agreed Direction

- Grid and alternating turns; capture the king to win. No mandatory check
  response: kings may enter danger or stand adjacent.
- Influence follows chess piece patterns: pawns diagonally and knights jumping.
  Sliding influence passes through a friendly piece only when that piece can
  also influence the same target; enemies and incompatible friends block it;
  movement still stops at blockers. Every contribution must follow that piece's
  own pattern; standing on a ray alone does not add strength. Friendly pieces on
  a reached square are defended. No splash initially.
- Attackers combine to increase capture odds; defenders reduce them. Browser play always uses target self-defense; the CLI retains switches for experiments.
- How to play explains that capture odds depend on the ratio of combined attacking
  to defending strength, including batteries, with doubled rooks as the example.

## Starting Rules (Provisional)

- Standard 8×8 board and army. One move or declared capture attempt per turn.
- Calculate odds before moving. Success removes the target and places the
  attacker on its square; failure spends the turn with both pieces unchanged.
- Show odds and contributing pieces before commitment. A compact hint at the bottom
  of the odds panel explains weights and the capture formula with actual A/D/k values
  and a numeric substitution (for the named highest-chance attacker in Piece exposure). Pieces influence squares
  even when moving would expose their king.
- Selecting either side's pieces shows current enemy capturers and their individual
  odds and self strength (including bonus), supporting contributions, plus defenders
  in the collapsed Piece exposure panel. Piece exposure shows
  the strongest current threat with the attacking side, capture notation, and odds. With
  nothing selected, it only warns about an exposed king of the side to move.
- Clicking a capture destination commits the attempt without a confirmation
  prompt. Show percentages for available captures. A
  touch-friendly Capture details selector shows contributors before commitment.
  Keep supporting pieces and defenders in the panel and hide threat cues during
  attack animations and promotion choice.
- Use touch-sized controls on phones and expose contributor names without tooltips.
- Keep promotion with piece choice in an on-board popup; choosing a piece commits
  the move, while cancellation spends no turn. Castling requires an unmoved king/rook and
  a clear path; attacked squares do not prohibit it.
- Keep New game in the main controls. The playable view has no hero, promotional
  taglines, or draft badge; settings live in a gear-opened modal. Settings shows
  the current game seed and an optional override. With a blank override, new games
  and FEN imports generate a fresh eight-character lowercase hexadecimal seed.
- En passant calculates supporting attack and external defense at the landing
  square; the captured pawn still contributes its own self-defense and bonus.
  Success removes the target and moves the attacker diagonally; failure spends
  the turn and expires the opportunity. Example: e5 takes d5 en passant by
  landing on d6; calculate influence at d6 and remove the pawn from d5 on success.
- Captures use a brief piece attack animation: land on success, recoil on failure,
  then show the outcome. Reduced-motion preferences skip it; it changes no odds or
  replay outcomes. Show the result for the displayed capture turn, including
  its roll when recorded. Inspection takes priority until cleared. Dismiss
  hides the result until the turn is revisited. Mark a miss on the attempted destination whenever that turn
  is displayed, including after restore and during replay.
- History navigation uses familiar first/back/forward/latest controls below the
  board. Use ←/→ to step through moves and ↑/↓ to jump to the start/latest position
  from anywhere in the play view. Home/End also work from the move list and replay controls.
  A chronological White/Black move list remains visible during review and marks
  the selected move. On phones, show the history in one horizontally scrolling
  line. Use algebraic notation without check markers.
  Captures use `x`, and failed captures appear in red with a trailing `~`. Navigation preserves the full
  record and randomness; Continue from here explicitly discards later turns.
- Analysis starts a temporary line from the displayed position. Apply the usual
  movement and odds rules with assumed capture success or a one-shot forced miss.
  Quiet moves leave a forced miss armed. Analysis uses no rolls and preserves
  the game record and replay cursor.
- The side to move can claim a draw when the current position has occurred
  three times. Five occurrences end the game automatically. Count the starting
  position and each position reached by a successful move. A failed capture
  spends the turn and adds no occurrence. Position identity includes the pieces,
  side to move, castling rights, and any available en passant capture.
  No-progress rules and retry restrictions remain open.


## Capture Odds

Use weighted contributors with a configurable self bonus. Piece strength is
**s = value^α**: α = 0 makes base weights equal; α = ½ gives pawn 1,
knight/bishop ≈1.7, rook ≈2.2, queen 3. King base value defaults provisionally to 1.

**A = sum of attacking strengths + b × capturer strength.**
**D = sum of external defending strengths + (1 + b) × target strength**, with
that entire target term omitted when self-defense is off. Supporting pieces
receive no bonus. Default b = 1.5 (range 0–2); b = 0 removes the direct-participant
bonus without selecting another mode. The former equal and capturer-only modes
are removed; α = 0 and b = 0 still allow equal contributions via variables.

Capture chance is **P = kA / (kA + D)**. Defaults are α = 0.5 and k = 2;
k = 1 remains configurable. At k = 2, A:D ratios of 1:1, 2:1, and 1:2 give
67%, 80%, and 50%. D = 0 guarantees a capture. The formula is agreed direction;
its parameters and balance remain open to playtesting.

Browser play always enables target self-defense and friendly x-ray support,
including saved and imported records. New game always uses the standard opening;
custom positions use FEN/record import. There are no browser toggles or position selector. The harness opts
in with `--self-defense` and `--xray-support`. At α = ½ and k = 2, a lone pawn
has 40% against an unsupported queen, including the self bonus on both participants.
All games and replays use the current engine. Seeded replay is deterministic within
those rules; rule changes may change outcomes or invalidate records. No legacy
rule paths or record-version branches are maintained.

With x-ray support, doubled rooks both contribute along a file, although only the
unblocked rook can make the capture. A bishop/queen battery retains both defenders
when an adjacent friendly pawn interposes and its diagonal attack reaches the
same target. A pawn farther away, or on a file, breaks the chain and blocks rear
support; so does a bishop on a file or a rook on a diagonal. Every intervening
piece must itself influence the target through the remaining compatible chain.
Enemy blockers still stop the ray; legal movement remains normally blocked.

## Odds Guide and Authored Playtests

How to play has a collapsed, read-only guide with the formula, piece weights, and
probability curve for the current game. New games and FEN imports use the standard
weights. PGN and JSON records retain their recorded weights under the current engine.
The CLI is the tuning surface for experiments.

Appearance follows the system by default. Light and Dark overrides apply
immediately and persist locally through tv-shared.

The harness provides five focused positions with questions, observation
prompts, and legal capture probes: commitment, formation, exchange/retries, lone
pawn versus queen, and defense through a friendly pawn. Harness `--inspect`
reports these probes without bot policy; self-play remains separate. Observe
retaliation and quiet alternatives before drawing conclusions from capture odds.

## Playtest Questions

- Is attacking with a valuable piece worth the better odds and retaliation risk?
- Can defended formations be profitably dismantled through maneuvering?
- Do failures create tension or tedious, stale retries? Do players understand the odds?
- Does target self-defense let valuable pieces take useful risks without making
  defended formations too hard to dismantle? Compare the active trial with baseline.

Tune probabilities if worthwhile attacks fail too often. Reconsider support or
capture rules if attacks are rarely worthwhile at all; curve tuning cannot fix
an inherently bad trade. Test before assuming defense is overpowered.

## Chance Chess PGN

The browser shares games as a PGN dialect with one tag per line and a blank line
before the moves. The format covers a single main line of play. Tag values are
JSON-escaped quoted strings. `[Variant "Chance Chess"]` is required. The standard opening is
implicit. For a custom start, include `[SetUp "1"]` and `[FEN "..."]`.

The fixed file defaults are `Alpha` 0.5, `AttackMultiplier` 2, `KingValue` 1,
`SelfBonus` 1.5, `SelfDefense` true, and `XraySupport` true. Export writes only
overrides as tags. Browser play requires both switches enabled.

Moves use the engine's algebraic notation without check markers. Append `~` to a
failed capture, including en passant and promotion attempts. Start numbering from
the FEN fullmove number when supplied (otherwise 1). End with `1-0` or `0-1`
after king capture, `1/2-1/2` after a repetition draw, or `*` for an unresolved
game. On import, a drawn result at a claimable position records the claim if
the game has yet to end automatically. For example:

```pgn
[Variant "Chance Chess"]

1. e4 d5 2. exd5~ *
```

The optional `Seed` tag makes import regenerate rolls and verify the recorded
outcomes. With no seed tag, the recorded outcomes are authoritative and past
rolls are unknown. Past captures consume no randomness from the continuation
seed. The browser uses the seed override from Settings or generates a fresh seed
when the override is blank. Imports preserve the override preference. Import checks move legality and
the final result in both modes. Exports omit the seed if any capture outcome
was imported without a roll. JSON remains the local save and CLI experiment
format.

## Deferred Ideas

- Lichess integration is deferred. See the [feasibility findings and revisit criteria](.declog.md#2026-12-08-defer-lichess-integration).
- **AOE / splash:** weaker influence spills into neighboring squares; strength
  and blocker behavior unresolved.
- **Automatic losses under influence:** resolve without declared captures;
  would need response windows, roll timing, and casualty-order rules.
- Gridless movement and real-time movement with cooldowns.

## Cursory Research

This idea was conceived and incubated before researching existing games.
A first search found substantial overlap:

- [Chess Attack](https://playgames2learn.com/wp-content/uploads/PlayGames2Learn.com-ChessAttack-FullGame-v200211.pdf): dice-based captures, piece strengths, and attacker/defender support; also wounds and self-defense.
- [2023 probabilistic variant](https://www.reddit.com/r/chessvariants/comments/120hk0w/chess_that_uses_probabilities_rather_than/): support changes capture odds; its author reports dense formations and low casualties.
- [Kung Fu Chess](https://kungfuchess.org/about): real-time movement, per-piece cooldowns, and king capture.
- [Analog Chess](https://github.com/ehulinsky/AnalogChess): gridless movement and overlap-based captures.

No exact match for the original gridless, real-time, fuzzy-influence combination
surfaced in this cursory search; this does not establish novelty.

## Next Useful Step

The first draft implements the provisional turn-based rules in a shared
TypeScript engine, with a static React board and CLI evaluation harness. It
defaults to White versus an approximate Fairy-Stockfish opponent. The selector
below the board offers either color against the bot or local two-player play.
Play for me delegates one turn. Player preferences persist. Online play is outside
this draft. Fairy-Stockfish uses king-capture rules and assumes successful captures
during search. The adapter uses the active rules to weigh hit and miss outcomes
when the suggested move risks a king or an unfavorable exchange. It checks the
opponent's immediate reply. Before a quiet move it also considers captures
beside its king, weighing the chance of each landing and the risk of losing
the king after the safest reply. Each check can request one restricted search
among similarly scored alternatives. The shared rules engine resolves actual rolls.
Keep the committed single-threaded build with explicit, scripted updates; ordinary
builds do not fetch or compile an engine, and no hosting service worker is required.
Browser play lazily loads a small single-threaded build, with no special hosting
headers; the CLI uses the same engine. King base attack value provisionally defaults to 1.

Games and preferences persist locally through tv-shared storage. The browser copies Chance Chess PGN and accepts PGN, JSON, or FEN on paste.

Tune α, k, self bonus, self-defense, and x-ray support on the included small
contested positions. Configuration and seeded game
records can be shared between UI and harness. The harness reports automatic repetition draws. Turn-capped or immobile runs
remain unresolved. See README.md for commands.
