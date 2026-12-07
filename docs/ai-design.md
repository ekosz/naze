# How the evaluator works, and how well

The trainer needs an AI that knows the best move **and can say why**. The strong mahjong programs
(Suphx, NAGA, Mortal) are neural networks that output a tile; nothing in them corresponds to "this
is suji" or "your hand is too far to push". This one is built the other way round: a number made of
parts a player would recognise, so that the reason for a move is the part that changed.

## What it borrows

- **Opponents as three questions**, from Mizukami and Tsuruoka, *Building a Computer Mahjong Player
  Based on Monte Carlo Simulation and Opponent Models* (IEEE CIG 2015). Their program never guesses
  an opponent's hand. It asks: are they tenpai, would this tile win for them, and what would it
  cost. `P(tenpai) x P(tile wins | tenpai) x points` per opponent is already an explanation. They
  learn the three with tens of thousands of weights; here they are a table lookup, a count of
  possible waits, and an estimate from what is showing.
- **Opponents as hazards, not hands**, from the same paper and from Kurita and Hoki, *Method for
  Constructing Artificial Intelligence Player with Abstraction to Markov Decision Processes in
  Multiplayer Game of Mahjong* (2019). Each go-around an opponent wins with some probability. That
  is cheap enough for a browser and needs no sampling.
- **Exact one-player value**, after tomohxx's shanten and expected-value algorithms and
  tenhou-pairi. Win probability and expected score of a hand follow from a recurrence over the
  tiles that improve it; no Monte Carlo, so the same position always gets the same numbers. An
  explanation built on sampling noise would contradict itself between runs.
- **Contrastive explanation**, from Miller, *Explanation in Artificial Intelligence: Insights from
  the Social Sciences* (2019): people ask "why this rather than that", want one or two causes, and
  take a cause more readily than a statistic. And **reward decomposition**, from Juozapaitis et
  al., *Explainable Reinforcement Learning via Reward Decomposition* (2019): if the value is a sum
  of meaningful parts, the explanation of a choice is the difference of the parts.

## The number

For every legal action:

```
EV = - deal-in now
     + (1 - deal-in now) x the better of push and fold
     - reserve
```

| Part | What it is | Where it is computed |
|---|---|---|
| deal-in now | per opponent: P(tenpai) x P(this tile completes a wait) x what their hand costs | `danger.ts` |
| points won | win probability x points, from the lookahead | `offense.ts` |
| the draw | 流局 ryuukyoku pays 3,000 from the noten players to the tenpai ones: what I receive if tenpai and pay if not, for the number of opponents expected to be tenpai. A folded hand pays too | `evaluate.ts` |
| deal-ins while pushing | the cost of every later discard, inside the lookahead, turn by turn | `offense.ts` |
| riichi stick | 1,000 whenever a riichi does not win | `offense.ts` |
| opponents' tsumo | my share of their self-draws, for as long as the hand lasts | `evaluate.ts` |
| fold | what my safest tiles cost once the safe ones run out | `evaluate.ts` |
| reserve | how dangerous the tile left spare in my hand would be if someone attacked next | `evaluate.ts` |

### Speed and value: the lookahead

A hand is a node. Its children are the hands it becomes by drawing one of its 受け入れ ukeire and
making the best discard. A 聴牌 tenpai hand is a leaf: each wait is scored with the real yaku, fu
and payment rules, with riichi, 裏ドラ uradora and 一発 ippatsu where they apply, and ron is made
easier or harder by the tile (honors and suji traps are thrown at you; middle tiles are not). Every
node carries curves indexed by "draws I still have": probability of winning, points won, tenpai at
the draw, sticks lost, deal-ins paid. One go-around is: survive the opponents, then draw.

Three things happen inside the tree rather than after it:

- **The others may win first.** Each opponent's chance of being tenpai grows with the turn (from
  the published tenpai-by-turn and tenpai-by-melds tables) and a tenpai opponent wins at a measured
  rate per go-around.
- **A threat may appear.** When someone declares riichi, a hand that is still far away usually
  gives up. A hand two or more away folds nine times in ten, a hand one away about half the time.
- **Pushing costs.** A tenpai hand pays for every tile it throws against whoever is tenpai by then.
  It may instead push only against the players who are already threats and fold when a new one
  appears, or fold at once if neither is worth it. A riichi hand cannot.

A closed hand is evaluated as a riichi hand, with the option of a pon on a 役牌 yakuhai pair. If it
could plausibly be finished open (yakuhai, 断么九 tanyao, a flush, 対々和 toitoi) it is also evaluated
as an open hand, where calls multiply how fast tiles arrive, and the better plan is kept.

Far from tenpai the tree is narrowed to an evenly spaced sample of the draws at each depth. At the
root, 手変わり tegawari is added: draws that do not lower shanten but leave a better hand after a
swap. Every discard that keeps the hand as close to tenpai as it can be is analysed this way. A
discard that goes back a shanten is first scored on a narrow tree, and in full only if that puts
it among the four best.

### Danger: counting waits

A tenpai hand waits on one pattern: a 両面 ryanmen, a 嵌張 kanchan, a 辺張 penchan, a pair or a
single tile. For an opponent, every pattern is listed with a weight: how common that shape is, times
the number of ways the tiles I cannot see could form it. A tile's danger is the share of the total
weight that wins on it.

Defensive theory then needs no special cases:

- 現物 genbutsu: every pattern through a tile they discarded is フリテン furiten.
- 筋 suji: the ryanmen that would also wait on their genbutsu is gone; kanchan, pair and single
  waits remain.
- 壁 kabe: the tiles a ryanmen would need are all visible, so it has no combinations.
- Honors: only pair and single waits apply, and fewer as copies appear.
- Late in the hand fewer patterns are left, so each survivor is likelier.

Three readings adjust the weights: a shape containing a tile they threw early is unlikely
(外側 sotogawa); shapes around the riichi declaration tile are likelier (跨ぎ筋 matagi-suji); a
kanchan whose wait is suji of their own discard is likelier (筋引っ掛け suji hikkake). An open hand
that sheds two suits is treated as a flush.

The shape weights are set from koba::blog's table of Tenhou 鳳凰卓 riichi hands, which splits each
tile class's danger by the wait that hits it. `pnpm calibrate` checks the result:

| Tile, right after a riichi | Model | Published |
|---|---|---|
| 無筋 4-5-6 | 12.0% | 11.6% |
| 無筋 3-7 | 8.4% | 8.4% |
| 無筋 2-8 | 7.4% | 7.7% |
| 無筋 1-9 | 6.1% | 6.7% |
| 片筋 4-5-6 | 8.2% | 7.1% |
| 筋 3-7 | 4.6% | 4.6% |
| 筋 2-8 | 3.3% | 3.5% |
| 筋 1-9 | 2.1% | 2.0% |
| 中筋 4-5-6 | 3.6% | 2.8% |
| Honor, none seen elsewhere | 3.9% | 4.3% |
| Honor, one seen elsewhere | 2.5% | 2.1% |

Model: mean over 3,000 simulated hands, from another player's seat. Published: koba::blog,
天鳳鳳凰卓の牌の危険度表, 1.3 million riichi.

### Kan

A kan is weighed against the best discard. The hand left after it is valued with one more draw
than usual (the replacement tile) and with the four tiles locked into a set, so a kan that takes a
tile out of a run shows up as a lost shanten. The new dora indicator is worth about 15% to a hand
(30% to a closed hand that will riichi, which gets a new 裏ドラ uradora as well) and the same to
each opponent, 30% to one already in riichi; that raises both my winnings and what their hands
cost me. A 加槓 kakan also pays the chance of 槍槓 chankan, taken from the danger model, and a
大明槓 daiminkan is treated as a call: it opens the hand and must clear the call margin.

### Placement

A 半荘 hanchan is won on the final order, not on points, so near the end the two come apart: 2,000
points that take you past the player ahead are worth far more than 2,000 that leave the order as
it was, and a deal-in to the player just behind costs more than the same deal-in to the leader.

Every amount the evaluator handles is a transfer between the four scores: my win (by tsumo from
everyone, by ron averaged over who might pay), a deal-in to one particular seat, one particular
opponent's tsumo. From South 3 each transfer is valued as

```
U(scores after) - U(scores now)      U = (1 - w) x my score + w x 10,000 x places beaten
```

with w = 0.75 in South 3 and 1 in South 4. "Places beaten" counts each opponent as a smooth
chance of finishing ahead of them: a gap is safer the larger it is and the fewer hands are left.
When the transfer ends the match (a win in South 4 by anyone but a dealer who carries on, or a
player going below zero) the count is exact, ties going to the seat nearer the first dealer. With
w = 0 the value is the points themselves, so single hands and the East round are untouched.
`src/ai/stakes.ts` holds all of it, and the explanation gains a point, "The score", that names the
gap being played for.

Measured (see below), this is worth about 0.04 of a place over the last two hands. With it on, the
evaluator in South 4 wins less often and deals in more, and still places better: it stops taking
cheap wins that lock in a bad place and stops fearing deal-ins that change nothing.

## Where the numbers come from

Every constant is in `src/ai/params.ts` with its source.

| Number | Source |
|---|---|
| Deal-in rate by tile class and wait shape | koba::blog, 天鳳鳳凰卓の牌の危険度表 (2021) |
| Tenpai probability by melds and turn | nisi, 鳳凰卓の基礎パラメータその14・初期聴牌率 |
| Share of hands tenpai by turn; riichi rate by turn | koba::blog, 天鳳統計(2) |
| Cost of dealing into a riichi, by dora in view | nisi, リーチと通常副露の見えてるドラ枚数別の打点 |
| Riichi tsumo and ron rates per turn, by wait | nisi, 鳳凰卓の基礎パラメータ (entries 425, 438) |
| Deal-ins while folding, by genbutsu held | nisi, entry 111 |
| Push/fold verdicts used as checks | 麻雀戦術wiki (ネマタ), 対立直自分聴牌 / 対立直自分不聴 |

These are statistics of top-level play. Weaker tables deal in more and fold less, so a riichi is
worth a little more there than the model says.

## What the tests hold it to

`test/evaluate.test.ts` fixes positions that standard theory agrees on: an isolated honor goes
before a block is broken; first to a good-wait tenpai declares riichi; so does a bad wait when it
is cheap to do; a far hand folds against a riichi with genbutsu, safest tile first; a good-wait
tenpai chases a riichi; the dora is kept.

`test/explain.test.ts` holds the explanations to what they may not say: a value for a hand that
will not win, a change "from 3-shanten to 3-shanten", two equal figures offered as a difference.
It plays a hand badly and well by turns and reads every explanation that comes out.

The real test is play. `scripts/hanchan-parallel.sh` puts the evaluator's first choice in one seat
against the three computer players for whole 半荘 hanchan (East 1 to South 4, scores carried, the
seat rotating through the four starting positions) and reports where it finishes:

| 1,008 hanchan, 10,724 hands | Average place | 1st | 2nd | 3rd | 4th | Average final score |
|---|---|---|---|---|---|---|
| Evaluator | 2.24 | 33.8% | 26.8% | 21.2% | 18.2% | 27,945 |
| Computer player 1 | 2.59 | 21.8% | 24.3% | 27.4% | 26.5% | 23,701 |
| Computer player 2 | 2.53 | 24.1% | 25.4% | 24.2% | 26.3% | 25,123 |
| Computer player 3 | 2.65 | 20.2% | 23.5% | 27.2% | 29.1% | 23,085 |

Break-even is 2.50 and one standard error on 1,008 hanchan is 0.035, so 2.24 is more than seven
standard errors better. With a computer player in the same seat the figure is 2.51 (2,016
hanchan). Per hand the evaluator wins as often as they do (18.6%) and deals in a little more
(10.8% against about 10%); the difference is that its wins are larger and it comes first a third
of the time.

An earlier version scored 2.32 over 560 hanchan, but against computer players who declared riichi
on every tenpai (see "How a change is judged"); the two figures are not on the same scale.

Two cautions. The computer players are simple, so this shows the evaluator is sound, not that it
is strong by human standards. And 25% of hands at this table end in a draw against about 15% in
real play, which rewards riichi-and-wait a little more than people would.

`pnpm arena` is the same match one hand at a time, for finer statistics (riichi rate, call rate,
tenpai at the draw). One hand swings thousands of points: fewer than about 2,000 hands, or a few
hundred hanchan, cannot tell two versions apart.

## How a change is judged

Three tools, in the order they are used.

**Forecast against outcome** (`scripts/predict-parallel.sh`). For every discard the evaluator
chooses it records what it forecast (chance to win, chance this tile deals in, points for the
hand) and what happened. No second version is needed, and it says where the model is off and in
which direction. It found that a fold from turn 15 was forecast to lose 451 points and lost 1,264
(the noten payment was not counted), and that hands two or more from tenpai win 1.4 to 2.4 times
as often as forecast while tenpai and 1-shanten hands are forecast correctly.

**Calibration of the inputs** (`pnpm calibrate`, `scripts/values.ts`): the danger model's chance
that a tile deals in, the chance an opponent is tenpai and the cost of a deal-in, each against the
computer players' real hands and the published tables.

**Paired comparison** (`scripts/ab-parallel.sh`). Two versions play the same deals against the
same opponents, whose random slips are keyed to the situation and not to a shared stream, so the
versions differ only where they choose differently. On 3,080 hands the standard error is about 40
points a hand; whole hanchan need thousands of pairs to see 0.02 of a place, so anything that
only matters late is measured on replayed endings (`--late`).

A change goes in behind a knob in `TUNING`, default off, and is switched on when it is right in
principle and not worse, or better by about two standard errors.

| Change | Measured | Decision |
|---|---|---|
| The tile being discarded counts towards furiten | +14 +/- 47 points a hand | on (a correction) |
| 本場 honba added to what an opponent's win costs | no difference | on (a correction) |
| A silent tenpai at its real value in the lookahead | +26 +/- 26 | on |
| Placement from South 3 | -0.041 +/- 0.015 places over the last two hands | on |
| Placement from South 2 as well | -0.010 +/- 0.009 | off |
| Real noten payments at the draw | +43 +/- 37, +47 +/- 37 | on |
| Far-hand correction, applied to each hand by its own shanten | -39 +/- 48, calls fall from 38% to 32% | off |
| Far-hand correction, a call judged by the hand before it | 0 +/- 44, +48 +/- 38 | on |
| A deal-in ends the hand inside the lookahead | -34 +/- 67 | off |
| Step-back discount on winnings only | -18 +/- 30 | off |
| No call margin | -6 +/- 41, calls rise from 32% to 50% of hands | off |
| Fold weight 0.6; reserve term off | -13 +/- 30; -2 +/- 42 | unchanged |
| Full analysis for every discard at the lowest shanten, not only the five ahead after the first pass | -12 +/- 15, 97% of hands unchanged, 206 to 285 ms a decision | on (a correction) |

| No far-hand correction on the 国士無双 kokushi part of a forecast; a discard goes back only as the kind of hand it is played for | 0 +/- 24, 97% of hands unchanged; see below for what it was fitted to | on (corrections) |
| The plan for a closed hand (stay closed, or call) chosen by the value the discard is graded on | +41 +/- 27, win 19.4% to 19.7%, deal-in 11.0% to 10.7%, 311 to 359 ms a decision | on |
| A yakuhai pair made into a set inside the lookahead even when that does not lower shanten (`yakuhaiPon`) | -32 +/- 40, 369 to 501 ms a decision | off |
| A closed hand that is nearer as chiitoitsu or kokushi also valued as an ordinary hand, the better kept (`ordinaryPlan`) | -4 +/- 28, 93% of hands unchanged, 365 to 459 ms a decision | on (a correction) |

The full-analysis row is a correction to the grading more than to the play. Tegawari was added only to the
five discards that led after a first pass without it, so a sixth lost whatever tegawari was worth
to the others. In 南3局 with 338m 15p 3345s 東北發發 and 8s drawn, 東 and 北 are both guest winds
and alike in every way; 東 was fifth, 北 sixth, and 北 was graded an inaccuracy, 150 points worse.
With the full analysis for both they come out equal. `test/explain.test.ts` holds that position.

**Kokushi was overrated twice over.** With 9m 1124679p 9s 南西白中 and 5s drawn at the first
turn (eight of the thirteen kinds and a pair: 4 away as kokushi, 5 away as an ordinary hand), 6p
was best and 西 a mistake by 660 points. `pnpm rollout` plays that hand out with the unseen tiles
shuffled, one line keeping only terminals and honors and the other playing as a computer player
does after 西. Over 20,000 hands each:

| Line | Points a hand | Wins | Forecast before | Forecast now |
|---|---|---|---|---|
| Kokushi, 6p first | -1,008 +/- 30 | 1.22% (yakuman 1.20%) | 3.7% (kokushi alone 2.47%) | 2.3% (kokushi alone 1.03%) |
| Ordinary, 西 first | -750 +/- 19 | 5.75% | 2.1% | 5.2% |

Two things were wrong. The far-hand correction, which stands for draws that widen a hand,
multiplied the kokushi forecast by 2.4, and kokushi cannot be widened: the tree's own 1.03% was
already right. And "going back a shanten" was measured against the lowest count of any kind of
hand, so every discard that played the ordinary hand was a step back from the kokushi count and
had its winnings halved. A discard now goes back only if it also goes back as an ordinary hand.
With both, 西 is 50 points behind 6p, which is "good". The rollout says the ordinary line is in
fact the better one here by about 250 points, with a kokushi line that deals in 12.6% of the
time against 7.2%; how much of that a better-played kokushi line would recover is not known, so
the evaluator still leans to kokushi from eight kinds more than play supports.

**The opponents were part of the problem.** Lowering every deal-in cost to 0.85, 0.7 and 0.55 of
its value measured better each time (+117 +/- 40 at 0.85). The reason was not the evaluator: the
computer players declared riichi on nearly every tenpai, so a closed opponent who had not declared
was tenpai 0% of the time until turn 12, where the published figure the evaluator uses is 13%. It
was guarding against something that table never did. The computer players now stay silent the way
people do (a hand that is big enough already, a bad wait, late in the hand): 19% of their wins are
silent, from 1%, and their riichi rate fell from 27% to 21%. Against them the same test of a 0.7
weight gives +68 +/- 50, and of halving the silent-tenpai chance +48 +/- 45, neither clear, so both
stay at the published values. A silent opponent here is still tenpai about half as often as at a
top table, so some of that gap is left.

## Known limits

- **Placement is weighed only from South 3.** Earlier hands are played for points. Adding South 2
  measured slightly better and South 1 slightly worse, neither clearly. Points changing hands
  between two opponents (the leader dealing in to the player behind me) are not modelled, and
  neither is what a dealer's 連荘 renchan is worth.
- **Far hands are corrected, not modelled.** The tree follows only draws that bring a hand closer
  to tenpai, so it forecast a hand two or more away to win about half as often as it does. The
  forecast is multiplied by a measured table (`FAR_HAND_WIN`, by shanten, turn and open or closed),
  which makes the number right without making the tree see why.
- **Yakuhai are undervalued far from tenpai.** The tree follows only draws that lower shanten.
  With five blocks and a yakuhai pair as the head, the third tile does not, so the hand that pons
  it and calls the rest is never seen and the pair counts only as a head that spoils 平和 pinfu.
  For the dealer in the East round, 2379m 45p 3478s with a pair of 東 comes out at +330 and with a
  pair of 西 at +587. Following that pon in the tree (`yakuhaiPon`) brings 東 to +446 but measured
  no better in play and a third slower, so it is off. A loose honor fares the same way: the dealer's
  loose 東, 白 and 西 come out within 15 points of each other, inside the 30 that grade as "best".
  Where the figures cannot separate loose honors the explanation says so and gives the usual order
  (客風 otakaze, then 役牌 yakuhai, then 連風牌) with what a set of each would be worth; the grade
  itself does not change.
- **A hand is valued along one road at a time.** With 77m 99m 555s 77s and five loose tiles the
  hand is two away as 七対子 chiitoitsu and also a 対々和 toitoi hand in waiting; the lookahead
  values it closed or open and keeps the better, not as a hand that can still become either. The
  plan used to be picked on the lookahead's raw figure and the discard then graded with the
  far-hand correction and tegawari on top, so the loose 2m landed on the open plan and came out
  120 points behind cutting a 5s from the triplet, and 2m and 9p, two loose tiles, could differ by
  hundreds. The plan is now picked by the graded value (`planByValue`): 2m is best and the 5s an
  inaccuracy. Letting a closed hand of pairs pon any of them inside the tree was tried as well; it
  moved this position by 40 points and tripled the time for such hands, and was left out.
  The same blindness ran the other way with 23m 78m 2p 55p 77p 99p 334s at turn 6: two away as
  chiitoitsu, three away as an ordinary hand that accepts far more. The closed tree follows only
  the lower count, so throwing the loose 2p was valued as chiitoitsu alone and came out 300 points
  behind throwing a 7p from the pair, although the 2p keeps the same ordinary hand and chiitoitsu
  as well. The hand is now also valued as an ordinary hand (`ordinaryPlan`): 2p is best, the 7p 40
  behind. It is still one road or the other, not both at once.
- **Kokushi from eight kinds is still a little overrated** (see "Kokushi was overrated twice
  over"). What a kokushi attempt costs in deal-ins, throwing middle tiles all hand, is charged at
  the same rate as any other hand that is not tenpai.
- **Going back a shanten is discounted by hand.** The tree finds tegawari only at the root, so it
  sees every improving draw of a slow hand but not all of a faster one's. Without a correction
  (`STEP_BACK_DISCOUNT`) it went backwards too often. Close to tenpai the tree is nearly exact and
  the correction is small.
- **Calls carry a fixed margin** (`CALL_MARGIN`) for what the tree does not count: the information
  given away and the tiles no longer available to fold with.
- **Reading is shallow.** Suji, kabe, early discards, the riichi tile and flushes are read; the
  order of 手出し tedashi and ツモ切り tsumogiri, and what a call implies about a hand, are not.
- **Value of opponents' open hands is an estimate** from yakuhai and dora showing.
- **Two moves within about a hundred points are a coin flip**, and the grades say so ("good").
