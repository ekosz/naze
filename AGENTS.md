# naze guide

何故 naze is a riichi mahjong trainer that grades each decision and explains it. One package:
TypeScript, React, Vite, Vitest, pnpm. No server, no language model.

## Commands

```sh
pnpm dev          # the app, http://localhost:5183
pnpm test         # all tests
pnpm typecheck
pnpm naze ...     # the trainer without a browser, JSON out (see scripts/naze.ts)
pnpm try          # rank and explain hand-built positions
pnpm calibrate    # danger model against simulated outcomes and the published table
pnpm arena 100 16 # evaluator in seat 0 against the bots: hands per process, processes
pnpm hanchan 20 16 # the same over whole hanchan, judged by placement (the figure that counts)
pnpm rollout 20000 # one starting hand played out both ways: 国士無双 kokushi or an ordinary hand
./scripts/ab-parallel.sh 110 28 --hands --b=riskWeight=1.2   # two versions on the same deals
```

To try a change without the UI, use `pnpm naze play --seed N --actions ...`: a session is a pure
function of the seed and the answers, so it replays exactly.

## Layout

```
src/engine/    rules only: tiles, shanten, yaku and scoring, one round as a state machine
src/ai/        view (what a seat may know), danger (waits an opponent may hold), offense (the
               lookahead), evaluate (the number and its parts), explain (reasons), bot, params
src/content/   the glossary
src/ui/        React; game.ts is the trainer loop
src/api.ts     the headless API
scripts/       naze (CLI), try, calibrate, selfplay, arena, hanchan, ab (paired A/B), rollout,
               workers.sh (the parallel runner the *-parallel.sh scripts share)
docs/          ai-design.md: how the evaluator works, its sources, its limits
```

`src/engine` knows nothing of `src/ai`; `src/ai` knows nothing of React. The evaluator only ever
sees an `Observation` (one seat's view), never the round.

## Rules

- **Japanese first.** A concept is named in Japanese followed by romaji (一盃口 iipeikou), never by
  an English name alone. In explanation text write `{{id}}`; the UI renders the pair and links it.
  `test/terms.test.ts` fails on an id with no glossary entry.
- **The trainer works without a language model.** Anything that needs one is an optional layer on
  the structured output.
- **Every number has a source.** Constants live in `src/ai/params.ts` with where they come from.
  Do not tune one by feel: change it, then run `pnpm calibrate` or `pnpm arena` and write down what
  moved.
- **The evaluator is checked by play, not by reading it.** After changing `offense.ts`,
  `evaluate.ts`, `danger.ts`, `stakes.ts` or `params.ts`, run `pnpm test` (the positions in
  `test/evaluate.test.ts` are ones theory agrees on), then measure.
- **A change to the evaluator goes in behind a knob and is measured before it is switched on.**
  Add it to `TUNING` in `params.ts` with the old behaviour as the default, check that default play
  is unchanged (`pnpm naze play --seed N --auto --brief` before and after), then compare with
  `scripts/ab-parallel.sh <pairs per process> <processes> --b=knob=value[,knob=value]`:
  - `--hands` for single hands, in points per hand. About 3,000 hands (11 minutes on 28
    processes) gives a standard error near 25 points.
  - no flag for whole hanchan, in places. 800 pairs gives a standard error near 0.03, too coarse
    for most changes.
  - `--late=K --reps=R` for something that only matters late: every opening is played once to
    kyoku K (4 is South 1, 7 is South 4) and the ending is replayed R times by each version.
  Switch a change on when it is right in principle and not worse, or when it is better by about
  two standard errors. Write the result into `docs/ai-design.md` either way.
- **A background run has two hours.** Keep one batch to about an hour and do not chain batches
  past the limit: the second of two hour-long comparisons was once cut off at 74%.
- **One batch of workers at a time.** `arena-parallel.sh`, `hanchan-parallel.sh` and
  `ab-parallel.sh` print a progress line a minute (games done, time to go, the difference so far),
  refuse to start while another batch runs, cap each worker's heap (about 200 MB each) and scale down to fit
  the memory limit of the shell they run in. Two uncapped batches of 28 once filled a 32 GB agent
  slice and the kernel killed the session. Stop a batch by stopping its runner; do not bypass
  `scripts/workers.sh`.
- **No sampling in the evaluator.** The same position must always get the same numbers.
- **Explanations are contrasts.** `explain.ts` says why one move beats another from the parts of
  their values. A new part of the value needs its sentence there.
