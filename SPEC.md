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
- Attackers combine to increase capture odds; defenders reduce them. The original
  no-self-defense baseline remains available alongside a target-strength trial.

## Starting Rules (Provisional)

- Standard 8×8 board and army. One move or declared capture attempt per turn.
- Calculate odds before moving. Success removes the target and places the
  attacker on its square; failure spends the turn with both pieces unchanged.
- Show odds and contributing pieces before commitment. A compact hint at the bottom
  of the odds panel explains weights and the capture formula with actual A/D/k values
  and a numeric substitution (for the named highest-chance attacker in Piece exposure). Pieces influence squares
  even when moving would expose their king.
- Selecting either side's pieces shows current enemy capturers and their individual
  odds, plus defenders in the inspection panel, without contributor markers on the
  board; this is a position inspection, not a forecast after moving.
- Clicking a capture destination commits the attempt without a confirmation
  prompt. Show odds on available targets; a touch-friendly Capture details selector
  shows contributors before commitment. Keep
  contributor markers off the board, including during attack animations.
- Use touch-sized controls on phones and expose move rolls and contributor names without tooltips.
- Keep promotion with piece choice in an on-board popup; choosing a piece commits
  the move, while cancellation spends no turn. Castling requires an unmoved king/rook and
  a clear path; attacked squares do not prohibit it.
- Keep New game in the main controls. The playable view has no hero, promotional
  taglines, or draft badge; settings live in a gear-opened modal.
- En passant uses odds at the captured pawn's square, counting the capturing
  pawn as an attacker plus normal influence from other pieces. Success removes
  the target and moves the attacker diagonally; failure spends the turn and
  expires the opportunity. Example: e5 takes d5 en passant by landing on d6;
  calculate support and defense at d5, not d6.
- Captures use a brief piece attack animation: land on success, recoil on failure,
  then show the outcome. Reduced-motion preferences skip it; it changes no odds or
  replay outcomes.
- Draw handling remains open: repetition and a no-progress limit need to account
  for failed captures and distinguish identical boards with different move rights.
  Candidate to evaluate, not implemented: threefold repetition for positions
  reached by actual moves, excluding failed-capture turns from the count; compare
  sixfold if threefold cuts meaningful play short. Include side to move, castling,
  and en passant rights in position identity; keep simulation budget cutoffs
  distinct from adjudicated game draws. Another candidate is to require a different
  move after repeated failed captures instead of ending the game; the threshold,
  scope of the restriction, reset condition, and behavior when no alternative exists
  remain unresolved. No retry restriction is implemented.

## Probability Experiments

Original k = 1 baseline: **P = A / (A + D)**, where A includes the capturer and supporting
attackers, and D includes defenders only. Equal contributions give 100% against
an undefended piece, 50% at 1:1, 67% at 2:1, and 33% at 1:2.

Try compressed piece strength **s = value^α** rather than raw chess values:
α = 0 makes pieces equal; α = ½ gives pawn 1, knight/bishop ≈1.7, rook ≈2.2,
queen 3. King attack strength needs a provisional value.

Compare on identical positions:

- **Capturer only:** A = capturer strength + number of supporting attackers;
  D = number of defenders. Rewards committing valuable pieces.
- **All contributors:** A and D sum piece strengths. Valuable pieces also
  provide stronger support and defense.

- **All + self bonus:** weighted attack and defense as in All contributors,
  plus `b × capturer strength` added to A and, when self-defense is enabled,
  `b × target strength` added to D. Configurable b defaults to 0.5 (range 0–2);
  b = 0 reproduces All contributors. Direct participants get the bonus;
  supporting pieces retain their normal weighted contributions.

An independent attack multiplier gives **P = kA / (kA + D)**. The current pacing
trial defaults to **k = 2** in browser and harness; k = 1 remains configurable.
At k = 2, A:D ratios of 1:1, 2:1, and 1:2 give 67%, 80%, and 50%.
The four strength models are an ongoing comparison, not a new decision awaiting
the user. Neither the strength mapping nor final curve is settled.

**Self-defense trial:** optionally add the target's `value^α` to D, separately from
friendly defenders. This target contribution uses compressed strength in all four
models, including equal attack/support strength; king strength uses its configured
provisional value. In All + self bonus, multiply this target contribution by
1 + b; disabling self-defense removes both its base strength and bonus.
At α = ½ and k = 1, a lone pawn has 25% against an unsupported queen; in capturer-strength mode, that queen has 75% against the pawn.

Fresh browser defaults enable self-defense and friendly x-ray support; saved
games and preferences retain their chosen settings. Settings can
turn either off. The harness uses the baseline configuration and opts in with
`--self-defense` and `--xray-support`, preserving all four model comparisons.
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

A 2026-12-05 heuristic opening comparison (30 games per model and k, seed
`pacing-dec5`, 160-ply cap, self-defense and x-ray on) found miss rates of
66%/56%/55% at k = 1 versus 49%/37%/40% at k = 2 for equal/capturer/all.
Unresolved runs fell only from 21/90 to 19/90. This supports a faster-capture
playtest, not a balance or strategy conclusion; repeated attempts still leave
a choice between retrying and developing, affected by the opponent's progress.

## Math Workbench and Authored Playtests

Experiment settings includes a live workbench for pending configuration against
captures on the current board. Show influence membership, role-dependent strengths,
and P = kA / (kA + D) separately; compare all four models without moving pieces
or consuming randomness. Piece weight tables, α/k presets, ratio curves, and named
contributions make the existing knobs inspectable; settings affect play only after
starting a new game. Alternative curves remain discussion candidates, not rules.

Browser and harness share five focused positions with questions, observation
prompts, and legal capture probes: commitment, formation, exchange/retries, lone
pawn versus queen, and defense through a friendly pawn. Harness `--inspect`
compares these probes without bot policy; self-play remains separate. Observe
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

## Deferred Ideas

- Human-readable variant PGN import/export alongside JSON replay records. Define
  notation for failed capture turns and preserve the seed, probability settings,
  and roll outcomes; standard FEN remains the starting-position format.
- Investigate a Lichess variant or fork once the rules settle; hosting,
  probabilistic resolution, and compatibility with its rules engine need a feasibility check.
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
supports local two-player play and a simple heuristic opponent; online play is
outside this draft. King base attack value provisionally defaults to 1.

Games and preferences persist locally through tv-shared storage. Copy/paste and
file transfer use JSON replay records with standard starting FEN, seed,
settings, and moves; no PGN extension has been defined.

Compare equal, capturer-only, all-contributor, and self-bonus strength on the included small
contested positions before selecting a formula. Configuration and seeded game
records can be shared between UI and harness. Turn-capped or immobile harness
runs are unresolved; they do not establish draw rules. See README.md for commands.
