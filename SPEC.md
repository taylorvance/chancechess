# Vibe Chess

Working title: the current grid/turn-based design has diverged from the original “Vibe Chess” vision of gridless, real-time play with fuzzy influence. Revisit the name once the intended feel is clearer. "Chance Chess" or "Chanss" are alternatives.

## Snapshot

Turn-based chess with probabilistic captures. Build overlapping influence to
improve attack odds or protect pieces; committing a stronger attacker may buy
better odds at the cost of exposing it to retaliation.

## Agreed Direction

- Grid and alternating turns; capture the king to win. No mandatory check
  response: kings may enter danger or stand adjacent.
- Influence follows standard chess attack patterns: pawns diagonally, knights
  jumping, sliding pieces stopping at the first occupied square. Friendly
  pieces on that square are defended. No splash initially.
- Attackers combine to increase capture odds; defenders reduce them. The target
  contributes no self-defense. Strength does not inherently provide armor.

## Starting Rules (Provisional)

- Standard 8×8 board and army. One move or declared capture attempt per turn.
- Calculate odds before moving. Success removes the target and places the
  attacker on its square; failure spends the turn with both pieces unchanged.
- Show odds and contributing pieces before commitment. Pieces influence squares
  even when moving would expose their king.
- Selecting either side's pieces shows current enemy capturers and their individual
  odds, plus defenders; this is a position inspection, not a forecast after moving.
- Clicking a capture destination commits the attempt without a confirmation
  prompt. Show odds on available targets and contributor previews on hover/focus.
- Keep promotion with piece choice. Castling requires an unmoved king/rook and
  a clear path; attacked squares do not prohibit it.
- En passant uses odds at the captured pawn's square, counting the capturing
  pawn as an attacker plus normal influence from other pieces. Success removes
  the target and moves the attacker diagonally; failure spends the turn and
  expires the opportunity. Example: e5 takes d5 en passant by landing on d6;
  calculate support and defense at d5, not d6.
- Draw handling remains open: repetition and a no-progress limit need to account
  for failed captures and distinguish identical boards with different move rights.

## Probability Experiments

Baseline: **P = A / (A + D)**, where A includes the capturer and supporting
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

An independent attack multiplier gives **P = kA / (kA + D)**; start with k = 1.
Neither the strength mapping nor final curve is settled.

## Playtest Questions

- Is attacking with a valuable piece worth the better odds and retaliation risk?
- Can defended formations be profitably dismantled through maneuvering?
- Do failures create tension or tedious retries? Do players understand the odds?
- Does zero self-defense make valuable pieces feel too fragile? Target-strength
  self-defense is an open experiment to consider; the baseline still excludes it.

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
file transfer use versioned JSON replay records with standard starting FEN, seed,
settings, and moves; no PGN extension has been defined.

Compare equal, capturer-only, and all-contributor strength on the included small
contested positions before selecting a formula. Configuration and seeded game
records can be shared between UI and harness. Turn-capped or immobile harness
runs are unresolved; they do not establish draw rules. See README.md for commands.
