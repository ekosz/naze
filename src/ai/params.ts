/**
 * Every tunable number in the evaluator, in one place, with where it comes
 * from. `scripts/calibrate.ts` prints how well the models built from these
 * match what actually happens in simulated games.
 */

/**
 * Relative weight of each final wait shape, per combination of tiles that
 * could form it. The opponent's wait is modelled as one pattern drawn from all
 * the patterns still possible, in proportion to weight x combinations; the
 * danger of a tile is the share of patterns that win on it. Calibrated so the
 * mid-game deal-in rates by category match the published tables for riichi
 * hands (see docs/ai-design.md).
 */
export interface WaitWeights {
  ryanmen: number
  penchan: number
  kanchan: number
  /** Extra weight for a kanchan that waits on a 2, 3, 7 or 8. */
  kanchanEdge: number
  shanpon: number
  tanki: number
  /** Multipliers on pair waits by tile class: honor, 1/9, 2/8. */
  shanponHonor: number
  shanponTerminal: number
  shanponEdge: number
  /** Multipliers on single-tile waits by tile class. */
  tankiHonor: number
  tankiTerminal: number
}

/**
 * Source: koba::blog "天鳳鳳凰卓の牌の危険度表" (1.3M riichi, Tenhou 鳳凰卓 2019),
 * which splits each tile class's danger by the wait shape that hits it:
 * ryanmen 4.6-4.7% per side, kanchan 0.8-1.2%, penchan 1.0%, shanpon 0.7%
 * (1.0% on 1/9, far more on live honors), tanki 0.4-0.5%. The ratios below
 * reproduce those shares once combinations of unseen tiles are counted.
 */
export const RIICHI_WAITS: WaitWeights = {
  ryanmen: 1,
  penchan: 0.2,
  kanchan: 0.2,
  kanchanEdge: 1.25,
  shanpon: 0.38,
  tanki: 0.24,
  shanponHonor: 4.2,
  shanponTerminal: 2,
  shanponEdge: 1.3,
  tankiHonor: 0.3,
  tankiTerminal: 1.4,
}

/**
 * Open hands lean on pairs (yakuhai, toitoi) far more than riichi hands do:
 * a live honor is 2-3x as dangerous against an open tenpai (nisi, 鳳凰卓の基礎
 * パラメータ: 11.3% at turn 12 against 5.9% for riichi).
 */
export const OPEN_WAITS: WaitWeights = {
  ryanmen: 1,
  penchan: 0.25,
  kanchan: 0.26,
  kanchanEdge: 1.2,
  shanpon: 0.6,
  tanki: 0.32,
  shanponHonor: 5,
  shanponTerminal: 1.4,
  shanponEdge: 1.2,
  tankiHonor: 1.3,
  tankiTerminal: 1.1,
}

/**
 * A hand usually waits on more than one pattern's worth of tiles (三面張
 * sanmenchan, ryanmen plus a pair, ...). Scales every tile's danger so the
 * totals match the published table.
 */
export const MULTI_WAIT_FACTOR = 1.12
/**
 * 筋引っ掛け suji hikkake: a kanchan or penchan whose wait is suji of the
 * player's own discard is about twice as common as its shape alone suggests
 * (it is what 1-3-5 and 1-2-4 shapes leave behind).
 */
export const SUJI_TRAP_FACTOR = 1.5

/** A wait that would be フリテン furiten is almost never chosen. */
export const FURITEN_PATTERN_FACTOR = 0.04
/** Holding a tile kind that the player threw away early is unlikely. */
export const EARLY_DISCARD_FACTOR = 0.55
/** How many of a player's first discards count as "early". */
export const EARLY_DISCARD_COUNT = 6
/** 跨ぎ筋 matagi-suji: shapes around the tile discarded to declare riichi are likelier. */
export const MATAGI_FACTOR = 1.35
/** Off-suit shapes for a hand that looks like 混一色 honitsu. */
export const HONITSU_OFFSUIT_FACTOR = 0.12

/**
 * Probability that a player who has NOT declared riichi is tenpai, by number
 * of open melds (0-3) and by go-around (index 0 = turn 1 ... 17 = turn 18).
 * Source: nisi, "鳳凰卓の基礎パラメータその14・初期聴牌率（修正版）" (Tenhou 鳳凰卓).
 */
export const TENPAI_BY_MELDS: number[][] = [
  [0.001, 0.002, 0.006, 0.014, 0.025, 0.04, 0.058, 0.079, 0.101, 0.123, 0.143, 0.162, 0.179, 0.193, 0.205, 0.216, 0.226, 0.223],
  [0.004, 0.012, 0.029, 0.055, 0.092, 0.137, 0.189, 0.244, 0.301, 0.354, 0.403, 0.443, 0.476, 0.503, 0.527, 0.547, 0.564, 0.563],
  [0.049, 0.078, 0.134, 0.202, 0.274, 0.347, 0.416, 0.481, 0.537, 0.586, 0.627, 0.66, 0.685, 0.702, 0.714, 0.723, 0.73, 0.726],
  [0.3, 0.395, 0.509, 0.604, 0.686, 0.745, 0.789, 0.823, 0.849, 0.867, 0.88, 0.889, 0.895, 0.896, 0.895, 0.893, 0.891, 0.88],
]

/**
 * Share of hands still in play that are tenpai by a given go-around (index =
 * turn), riichi included. Source: koba::blog 天鳳統計(2), shanten by turn. Used
 * for how soon a quiet opponent becomes dangerous.
 */
export const TENPAI_BY_TURN = [0, 0.001, 0.003, 0.01, 0.025, 0.05, 0.086, 0.131, 0.181, 0.231, 0.278, 0.32, 0.355, 0.384, 0.406, 0.424, 0.438, 0.45, 0.483, 0.483]

/**
 * Average points paid when dealing into a riichi, seeing no dora, and how much
 * each dora or red five I can see lowers it. Source: nisi, "リーチと通常副露の
 * 見えてるドラ枚数別の打点" (non-dealer 5,862 -> 4,822 for 0 -> 4 dora visible).
 */
export const RIICHI_RON_VALUE = { child: 5860, dealer: 8270, perDora: { child: 260, dealer: 320 }, perAka: { child: 230, dealer: 300 } }
/** Average points for an unreadable silent tenpai. */
export const DAMA_RON_VALUE = { child: 4200, dealer: 6000 }

/**
 * Chance per go-around that a tenpai opponent wins without my help. A riichi
 * is measured directly: 5.6-6% tsumo plus about 1.5% ron from each of the two
 * other players, a little more when one of them is pushing (nisi, 鳳凰卓の基礎
 * パラメータ, entry 425). Silent and open tenpai are fed more freely because
 * nobody is folding against them. The quiet and open figures are set so that
 * a table of three ordinary opponents ends about 78% of hands with one of them
 * winning when I never do, which is what a 16% draw rate and a 21% win rate
 * per player imply.
 */
export const OPP_WIN_HAZARD = { riichi: 0.095, open: 0.115, quiet: 0.13 }
/** Share of that hazard that is tsumo (I pay part of it even when folding). */
export const OPP_TSUMO_SHARE = 0.55

/**
 * How likely one opponent's discard is to be a given winning tile, relative to
 * my own draw. Against a riichi, people fold: a ryanmen is fed 1.2-1.9% per
 * player per turn against about 7% for the tsumo (nisi entry 438).
 */
export const RON_FACTOR = { riichi: 0.24, dama: 0.7, open: 0.35 }
/**
 * How readily an opponent discards a tile I could call, relative to how often
 * I would draw it: freely for honors and terminals, much less for the middle
 * tiles everyone wants.
 */
export const CALL_FACTOR = { honor: 1, terminal: 0.8, edge: 0.6, middle: 0.45 }
/**
 * Ron comes easier on tiles people think are safe to throw. From the per-wait
 * ron rates in nisi entry 438: 1-4 / 6-9 ryanmen 1.95%, 2-5 1.46%, 3-6 1.23%,
 * honor waits 2.4-3.3%, and suji traps 3-7x a non-suji wait on the same tile.
 */
export const RON_TILE_BIAS = { honor: 3, terminal: 1.6, edge: 1.15, inner: 0.85, middle: 0.7, sujiTrap: 2.6 }

/**
 * Chance a winning riichi gets at least one more han from 裏ドラ uradora or 一発
 * ippatsu (ippatsu alone is 19% of riichi wins in 鳳凰卓; ura about 30%).
 */
export const RIICHI_BONUS_HAN = 0.42
/**
 * After my riichi the others mostly fold, so they reach tenpai about half as
 * fast (nisi: with a riichi out an open hand advances about half as fast).
 */
export const RIICHI_SLOWS_OTHERS = 0.5
/** After my riichi the others fold more: their win hazard is scaled by this. */
export const RIICHI_INTIMIDATION = 0.75

/**
 * Chance that a closed hand has become a visible threat by a given go-around
 * (index = turn): it has declared riichi. Source: cumulative riichi rate by
 * turn, koba::blog 天鳳統計(2) (4.1% by turn 6, 12.1% by turn 10, 17% by the end).
 */
export const RIICHI_BY_TURN = [0, 0, 0.001, 0.004, 0.013, 0.025, 0.041, 0.06, 0.082, 0.102, 0.121, 0.136, 0.149, 0.158, 0.164, 0.167, 0.169, 0.17, 0.17, 0.17]

/**
 * When an opponent becomes a threat (riichi, or an open hand reaching tenpai)
 * a hand that is not tenpai usually gives up. Chance that it does, by shanten:
 * index 1 = 一向聴 iishanten, 2+ = further away. A tenpai hand keeps going.
 */
export const FOLD_WHEN_THREATENED = [0, 0.55, 0.9]

/**
 * Discount on the winnings of a discard that goes back a shanten, by the
 * shanten it goes back to (index). The lookahead finds 手変わり tegawari only at
 * the root, so it sees every improving draw of the slower hand (there they all
 * count as ukeire) but misses the faster hand's beyond the first step. The
 * further from tenpai, the more steps that happens over. Measured against the
 * bots: without this the evaluator went backwards in one calm decision in
 * eight and lost to plain widest-hand play. Close to tenpai the tree is nearly
 * exact, so giving up a bad tenpai for a better hand is still found.
 */
export const STEP_BACK_DISCOUNT = [1, 0.95, 0.88, 0.75, 0.62, 0.5, 0.5, 0.5, 0.5]

/**
 * Being tenpai instead of noten at an exhaustive draw. The 3,000 points of
 * ノーテン罰符 noten bappu make the swing 2,500 to 3,000 whenever the table is
 * not all tenpai or all noten.
 */
export const TENPAI_AT_DRAW_VALUE = 2400

/** Chance that somebody becomes a threat before my next few discards, by turn. */
export function threatSoon(turn: number): number {
  if (turn <= 3) return 0.04
  if (turn <= 5) return 0.1
  if (turn <= 7) return 0.18
  if (turn <= 10) return 0.26
  return 0.3
}

/** Verdict thresholds, in points of expected value lost. */
export const GRADES = [
  { id: 'best', max: 30 },
  { id: 'good', max: 110 },
  { id: 'inaccuracy', max: 320 },
  { id: 'mistake', max: 850 },
  { id: 'blunder', max: Infinity },
] as const

export type GradeId = (typeof GRADES)[number]['id']

/**
 * What a new 槓ドラ kan dora indicator does to a hand's value. A random
 * indicator matches 14/34 = 0.41 tiles of a 14-tile hand; a riichi hand also
 * gets a new 裏ドラ uradora indicator, so 0.82. A han doubles a hand below
 * 満貫 mangan and does nothing above a limit, so on average 0.41 han is worth
 * about 15% and 0.82 han about 30%.
 */
export const KAN_DORA = { ownClosed: 1.3, ownOpen: 1.15, riichi: 1.3, other: 1.15 }

/**
 * What a call has to be worth, beyond the points the lookahead gives it,
 * before it beats passing. A call gives away information and leaves three
 * fewer tiles to fold with for the rest of the hand, neither of which the
 * lookahead counts. Measured against the bots (scripts/arena.ts, 2,800 hands
 * per setting): with no margin the evaluator called in 53% of hands, with this
 * one about as often as strong players do (roughly a third), for the same
 * points per hand.
 */
export const CALL_MARGIN = 120

/**
 * Knobs for experiments in scripts/arena.ts. Left at these values in the app.
 */
export const TUNING = {
  /** Extra expected points a call must be worth before it is chosen over passing. */
  callMargin: CALL_MARGIN,
  /** Multiplier on every deal-in cost: above 1 plays more cautiously. */
  riskWeight: 1,
  /** Multiplier on the safety-reserve term. */
  reserveWeight: 1,
  /** Multiplier on how readily a hand that is not tenpai folds to a new threat. */
  foldWeight: 1,
  /** 1: the tile being discarded counts towards furiten of the hand it leaves. */
  furiten: 1,
  /** 1: 本場 honba is added to what an opponent's win costs. */
  honba: 1,
  /** 1: in the lookahead a deal-in ends the hand, instead of only costing points. */
  dealEnds: 0,
  /** 1: the step-back discount applies to winnings only, not to sticks and deal-ins. */
  stepCosts: 0,
  /** 1: a closed hand that reaches tenpai may stay silent at its real value (ron included when it has a yaku). */
  damaLeaf: 1,
  /**
   * 1: lift the win forecast of hands two or more away from tenpai by FAR_HAND_WIN.
   * 2: the same, but a call is judged with the correction of the hand before it.
   */
  farHand: 2,
  /**
   * Multiplier on the chance that a closed opponent who has not declared
   * riichi is tenpai (黙聴 damaten). 1 is the Tenhou 鳳凰卓 figure. The computer
   * players here almost always declare, so against them the true figure is
   * near 0; this knob measures how much of the evaluator's caution that is.
   */
  quietTenpai: 1,
  /**
   * 1: at an exhaustive draw, pay and receive what the 3,000 pool really gives
   * for the number of other players expected to be tenpai, and charge a folded
   * hand its noten payment too. 0: a flat TENPAI_AT_DRAW_VALUE for being tenpai.
   */
  notenPay: 1,
  /**
   * 1: every discard that keeps the hand as close to tenpai as it can be gets
   * the full analysis (手変わり tegawari included). 0: only the five that led
   * after the first pass, which let two discards that are the same in every
   * way (two guest winds) come out 150 points apart when the cut fell between
   * them. Measured -12 +/- 15 points a hand over 3,080 hands, 97% of them
   * unchanged, for about 40% more time a decision: on, as a correction.
   */
  refineAll: 1,
  /**
   * 1: the far-hand correction is not applied to the 国士無双 kokushi part of a
   * forecast. That correction stands for draws that widen a hand, and kokushi
   * cannot be widened: it needs its thirteen kinds and nothing else helps.
   * Source: scripts/rollout.ts, eight kinds and a pair at the first draw played
   * out 20,000 times: the yakuman came in 1.20% of the time, the tree alone
   * forecast 1.03%, and with the correction on top 2.47%.
   */
  plainKokushi: 1,
  /**
   * 1: a discard only "goes back" (and is discounted for it) if it goes back
   * as the kind of hand it is played for. 0: it is measured against the
   * lowest count of any kind, so with eight kinds for kokushi (4 away) and an
   * ordinary hand 5 away, every ordinary discard was treated as a step back
   * and its winnings halved. Source: the same rollout, where the ordinary hand
   * won 5.75% of the time against a forecast of 2.1% (5.2% with this on).
   * Both knobs together: 0 +/- 24 points a hand over 3,080 paired hands.
   */
  formSteps: 1,
  /**
   * 1: when a closed hand could also be finished by calling, the plan is
   * chosen by the value the discard is graded on. 0: by the lookahead's raw
   * figure, before the far-hand correction and tegawari, so two discards of
   * the same kind could land on different plans and come out hundreds of
   * points apart. Measured +41 +/- 27 points a hand over 3,080 hands, for
   * about 15% more time a decision.
   */
  planByValue: 1,
  /**
   * 1: inside the lookahead a 役牌 yakuhai pair may be made into a set (ponned,
   * or its third tile drawn) even when that does not lower shanten, if the
   * open hand it leaves is worth more. 0: only when it lowers shanten, so with
   * five blocks and a yakuhai pair the pon was never seen, and a pair of 東
   * came out worth less to the dealer than a pair of 西. Measured
   * -32 +/- 40 points a hand over 3,080 hands and a third more time a
   * decision: off. It narrows that gap (see docs/ai-design.md) without closing it.
   */
  yakuhaiPon: 0,
  /**
   * 1: a closed hand that is closer counted as 七対子 chiitoitsu or 国士無双
   * kokushi than as an ordinary hand is also valued as the ordinary hand, and
   * the better kept (needs planByValue). 0: the tree follows only the lower
   * count, so with four pairs a loose 2p looked worse to throw than one of a
   * pair: throwing from the pair "became" the wide ordinary hand, while
   * throwing the 2p, which keeps that same hand and chiitoitsu too, was
   * valued as chiitoitsu alone. Measured -4 +/- 28 points a hand over 3,080
   * hands, for about a quarter more time a decision: on, as a correction.
   */
  ordinaryPlan: 1,
  /** How far points are replaced by placement in the South round: 0 not at all, 1 the full schedule. */
  placement: 1,
  /**
   * First kyoku (0-7) in which placement is weighed at all. 6 is South 3:
   * measured on replayed endings, that is where it has been shown to help.
   */
  placementFrom: 6,
  /** Score gap, per square root of hands left, at which being ahead is about 73% to stay ahead. */
  placementTau: 4500,
  /**
   * The same in the last hand, where the order only changes without me if
   * two other players exchange points: a much narrower band.
   */
  placementLastTau: 1300,
}

/**
 * How much of the value of a hand is placement rather than points, by kyoku
 * (East 1 ... South 4). In the East round the scores have a whole round to
 * move, so a point is a point; by South 4 only the final order counts.
 */
export const PLACEMENT_WEIGHT = [0, 0, 0, 0, 0.25, 0.5, 0.75, 1]
/** What one place in the final order is worth, in points. Sets the exchange rate between the two. */
export const PLACE_VALUE = 10000


/**
 * How much more often a hand far from tenpai wins than the lookahead says.
 * The tree follows only draws that bring the hand closer; a far hand also
 * improves through draws that widen it, which the tree sees one step of at
 * most. Indexed [closed, open][shanten 2, 3, 4+][turn 1-4, 5-8, 9-12, 13+].
 * Source: scripts/predict.ts, forecast against outcome over the evaluator's
 * own decisions; tenpai and 1-shanten forecasts come out right and need none.
 */
export const FAR_HAND_WIN: number[][][] = [
  [
    [1.55, 1.55, 1.3, 1],
    [1.85, 1.85, 1.3, 1],
    [2.4, 1.7, 1.2, 1],
  ],
  [
    [1.35, 1.35, 1, 1],
    [1.7, 1.7, 1.1, 1],
    [1.7, 1.5, 1, 1],
  ],
]
