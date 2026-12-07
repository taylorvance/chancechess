# Fairy-Stockfish browser engine

Fairy-Stockfish by Fabian Fichter and contributors, based on Stockfish.
Single-threaded browser packaging by Vibes DIY; this is a third-party build,
not an official Fairy-Stockfish release. License: [GPL-3.0-or-later](LICENSE).

<!-- engine-pin:start -->

These files are unmodified, locally served copies from
[VibesDIY/fairy-stockfish-single commit 2090da95d08bc8c48e16114616e1b2a83a9570e4](https://github.com/VibesDIY/fairy-stockfish-single/tree/2090da95d08bc8c48e16114616e1b2a83a9570e4).
That revision contains the build script, upstream engine pin, compiler workflow,
patch, and loader source needed to identify the corresponding source.

SHA-256 (checked by `npm run smoke`):

- `fairy-stockfish.js`: `23f02a72b208b92ee494e949ad75b272d0bd270dd70d86398be4bac441f595be`
- `fairy-stockfish.wasm`: `486ed322595b87289d30b247f1588e6bdaaf8c76d073e1bb0091ce3017e77f32`
- `LICENSE`: `0b383d5a63da644f628d99c33976ea6487ed89aaa59f0b3257992deac1171e6b`

<!-- engine-pin:end -->

## Updates

Run `npm run engine:update -- <full-commit-sha>` to download a specific build and
regenerate the pin, hashes, and source block above. All downloads finish before
local files are replaced. With no argument, the command restores the current pin
and verifies its recorded hashes. Ordinary installs and builds never fetch the engine.

Review the selected revision's build script, pinned upstream source, patch, glue,
and compiler workflow before committing an update. New hashes fingerprint downloaded
files; they do not independently verify the publisher or the binary's source.
Update the review notes and any changed size/runtime claims here and in README.md,
then run `npm run verify` and `npm run smoke`. Never follow a moving branch.

## Reviewed build characteristics

Together: 1,182,212 bytes uncompressed, about 395 KB with gzip. The build starts
with 64 MiB of WASM memory; our adapter sets an 8 MiB search hash. It runs on one
worker, loads only when first used, and requires no SharedArrayBuffer or special
hosting headers. No neural network download is needed.

## Due diligence (2026-12-06)

This review covers build `2090da95d08bc8c48e16114616e1b2a83a9570e4`,
Fairy-Stockfish `4e3d0147d5b8da1b780a29f0b3e1d24311d028fa`, and Emscripten 3.1.74.
It does not automatically apply to later updates.

Reviewed that build's script, compiler flags, CI workflow, complete C++ patch,
loader glue, and shipped JS loader. The patch changes threading/command dispatch
and defaults to classical evaluation; no unrelated behavior was found. The loader
has no embedded external endpoints, telemetry, dynamic JavaScript evaluation, or
browser-storage calls; its network operations load the WASM file. The WASM imports
match the loader's Emscripten runtime functions, with no socket or arbitrary-JS
execution imports.

The isolated browser check blocks off-origin requests, verifies king captures,
adjacent kings, castling through attack and en passant, and records load/search
timings. It observed no off-origin requests. The app serves these pinned assets
itself, without a runtime CDN dependency.

Limits: no independent publisher reputation, verified release attestation, or
local reproducible rebuild was established. Source review, hashes, and observed
behavior reduce risk; they do not prove an arbitrary binary harmless. Updates
need the same review and new hashes, rather than following a moving branch.
