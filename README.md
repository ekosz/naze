# 何故 naze

A riichi mahjong trainer that tells you **why**.

You play hands against three computer players. Every discard, every 立直 riichi decision, every
ポン pon / チー chii chance and every カン kan is graded, and when a move gives something up the trainer explains what,
in the vocabulary strong players use: 受け入れ ukeire, 現物 genbutsu, 筋 suji, 押し引き oshihiki,
ダマ dama. Every term is a link to a short lesson.

It runs entirely in the browser. There is no server and no language model behind it.

## Run it

```sh
mise install        # node and pnpm, once
pnpm install
pnpm dev            # http://localhost:5183
```

`pnpm test` runs the tests, `pnpm build` makes a static site in `dist/`.

## What is in it

- **Single hands or a 半荘 hanchan.** A random deal, a random 親 oya, three opponents who play
  like ordinary club players. In a hanchan the scores, the deal and the 本場 honba carry from East 1
  to South 4 and you get a final placement. When a move is at least an inaccuracy the trainer stops
  before playing it, explains, and lets you take it back, play its move, or play yours anyway.
- **何切る nani kiru drills.** Jumps straight to positions with one clearly best answer, by theme:
  tile efficiency, push or fold, riichi or not, call or pass.
- **Concepts.** 128 terms, Japanese first and romaji second, each with what it is, when it applies
  and the mistake people make with it. The ones behind your own slips are listed first.
- **Progress.** How your decisions graded, points given up per decision, and which concepts the
  lost points trace back to.
- **Hints, in two steps.** First what kind of decision this is, then the tile.
- **Go back.** Any decision can be selected again, in this hand or an earlier one of the hanchan,
  and the table put back to that moment to try the other line: the same deal, the same opponents'
  moves. "Replay this hand" does it from the first tile. A hand played again is not counted twice
  in Progress.

## How a move is judged

Every legal move gets one number, expected points, built from parts that are kept:

```
EV = - deal-in now
     + (1 - deal-in now) x the better of
           push:  points won + tenpai at the draw - deal-ins while pushing - riichi stick - opponents' tsumo
           fold:  - deal-ins once safe tiles run out - opponents' tsumo
     - what is left in hand if someone attacks next
```

- **Points won** come from a lookahead over every tile that improves the hand (ukeire), the best
  discard after each, down to 聴牌 tenpai, where each wait is scored with the real yaku and scoring
  rules. Nothing is sampled: the same position always gets the same numbers.
- **Deal-in** comes from counting. For each opponent, every wait they could still hold given their
  discards and the tiles in view is weighed by how common that shape is; a tile is as dangerous as
  the share of those waits it completes. Genbutsu, suji, 壁 kabe and one-chance are not special
  cases in the code, they fall out of the count.
- **The explanation** is the difference between your move and the best one, part by part, largest
  first.

The numbers behind the models (deal-in rate by tile class, how often an open hand is tenpai, what a
riichi costs and how often it wins) are published statistics from Tenhou 鳳凰卓 games. Played
against the three computer players over 1,008 hanchan, the evaluator's own choices finish 2.24 on
average (2.50 is break-even), first 34% of the time and last 18%.
[docs/ai-design.md](docs/ai-design.md) has the design, the sources, how well the models match, and
what the evaluator still gets wrong.

## Without the browser

A session is a pure function of a seed and the answers given so far, so the trainer can be driven
from a script, a test or an AI agent.

```sh
pnpm naze play --seed 42                    # deal hand 42, stop at my first decision
pnpm naze play --seed 42 --actions 8m,best  # give answers; see the grade, the reasons, the next decision
pnpm naze play --seed 42 --auto --brief     # play the hand out on the evaluator's choices
pnpm naze analyze --hand 234m456p23478s55z9m --indicators 9m --turn 7 --pick 9m
pnpm naze term genbutsu
```

Output is JSON: the table, my hand, what I may answer, the evaluator's ranking of every answer with
its parts, and the explanation for the answers already given. The same functions are exported from
[src/api.ts](src/api.ts) (`playSession`, `analyzePosition`, `glossary`). In the dev server the
running game is also at `window.naze`.

Tools for working on the evaluator itself:

```sh
pnpm try                      # rank and explain a set of hand-built positions
pnpm calibrate 3000           # danger model against what really happens, next to the published table
pnpm selfplay 2000            # table statistics of the computer players
pnpm arena 100 16             # the evaluator in seat 0 against the bots (hands per process, processes)
pnpm hanchan 20 16            # the same over whole hanchan: average placement, 1st-4th shares
./scripts/ab-parallel.sh 110 28 --hands --b=riskWeight=1.2   # two versions of the evaluator on the same deals
```

## Rules at this table

Four players, ありあり: 喰いタン kuitan and 後付け atozuke allowed, one 赤ドラ akadora per suit,
一発 ippatsu and 裏ドラ uradora, more than one player may ロン ron, 暗槓 / 加槓 / 大明槓. No abortive
draws, no 流し満貫 nagashi mangan, no 包 pao. Single hands are dealt fresh at 25,000 points; a
hanchan runs East 1 to South 4 with 連荘 renchan, ends early if someone falls below zero, and has
no West round.

## Where it could go next

Ideas that fit the same engine, roughly in order of value for an intermediate player:

- **Review your real games.** Import a 天鳳 Tenhou or 雀魂 Mahjong Soul log and get the same
  grading and explanations on your own decisions.
- **A mistake deck.** Positions you got wrong come back days later, spaced out, until you get them
  right.
- **Reading drills.** Guess the riichi player's wait from the pond, then see the hand; rank your
  own tiles from safest to most dangerous and compare with the count.
- **Say why before you see why.** Pick your reason (speed, value, safety) along with your tile;
  being right for the wrong reason is worth knowing.
- **Placement.** The evaluator plays every hand for points. Score situation, オーラス oorasu
  targets and ラス回避 rasu-kaihi need the rank-point tables added as another named part.
- **Stronger and weaker tables.** Opponents that push more, or call more, to practise against the
  kind of game you actually play in.

### Where a language model would help

The trainer does not need one, and the judgement should stay with the engine, which can show its
working. A model through the OpenRouter API would be useful as a narrator over the engine's
structured output:

- **Follow-up questions.** "Why not the 9s?", "what if the dora were 4p?" answered from the
  candidate table and by re-running `analyzePosition`, so the reply is grounded in numbers.
- **Explanations at your level.** The same facts worded for someone who has not met suji yet, or
  for someone who wants only the numbers.
- **A coach's summary of a session.** Twenty graded hands turned into three habits to work on,
  with the positions that show each.
- **Socratic hints.** A question that points at the deciding factor without naming the tile.
- **Lessons from your leaks.** A short custom lesson on the concept your lost points trace back
  to, built from your own positions.

## Credits

- Strategy vocabulary and many of the rules of thumb follow Daina Chiba, *Riichi Book 1*, and the
  Riichi Nomi advanced-concepts material.
- Statistics: nisi's 鳳凰卓の基礎パラメータ series, koba::blog's 天鳳鳳凰卓の牌の危険度表 and 天鳳統計,
  麻雀戦術wiki (ネマタ).
- Tile images: see [src/assets/tiles/ATTRIBUTION.md](src/assets/tiles/ATTRIBUTION.md).
