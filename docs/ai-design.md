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
| tenpai at the draw | chance of being tenpai when the wall runs out x 2,400 | `offense.ts` |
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
swap.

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

The real test is play. `scripts/hanchan-parallel.sh` puts the evaluator's first choice in one seat
against the three computer players for whole 半荘 hanchan (East 1 to South 4, scores carried, the
seat rotating through the four starting positions) and reports where it finishes:

| 560 hanchan, 5,940 hands | Average place | 1st | 2nd | 3rd | 4th | Average final score |
|---|---|---|---|---|---|---|
| Evaluator | 2.32 | 28.6% | 28.2% | 26.3% | 17.0% | 27,430 |
| Computer player 1 | 2.55 | 23.0% | 25.0% | 26.3% | 25.7% | 24,155 |
| Computer player 2 | 2.52 | 25.5% | 24.5% | 22.9% | 27.1% | 24,777 |
| Computer player 3 | 2.62 | 22.9% | 22.3% | 24.6% | 30.2% | 23,440 |

Break-even is 2.50 and one standard error on 560 hanchan is 0.047, so 2.32 is nearly four standard
errors better. With a computer player in the same seat the figure is 2.51 (2,000 hanchan). Per hand
the evaluator wins about as often as they do (18.1%) and deals in no more (8.8%); the difference is
that its wins are larger and it comes last far less often.

Two cautions. The computer players are simple, so this shows the evaluator is sound, not that it
is strong by human standards. And they fold readily against a riichi, so at this table 28% of hands
end in a draw against 16% in real play, which rewards riichi-and-wait more than people would.

`pnpm arena` is the same match one hand at a time, for finer statistics (riichi rate, call rate,
tenpai at the draw). One hand swings thousands of points: fewer than about 2,000 hands, or a few
hundred hanchan, cannot tell two versions apart.

## Known limits

- **Placement is weighed only from South 3.** Earlier hands are played for points. Adding South 2
  measured slightly better and South 1 slightly worse, neither clearly. Points changing hands
  between two opponents (the leader dealing in to the player behind me) are not modelled, and
  neither is what a dealer's 連荘 renchan is worth.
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
