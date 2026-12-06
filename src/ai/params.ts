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
 * Chance that a closed hand has declared riichi or is silently tenpai by a
 * given go-around (index = turn). From the cumulative riichi rate and the
 * shanten-by-turn tables in koba::blog 天鳳統計(2).
 */
export const MENZEN_TENPAI_CDF = [0, 0.003, 0.01, 0.02, 0.03, 0.06, 0.09, 0.135, 0.18, 0.225, 0.27, 0.305, 0.34, 0.36, 0.38, 0.395, 0.41, 0.415, 0.42, 0.42]

/**
 * Average points paid when dealing into a riichi, seeing no dora, and how much
 * each dora or red five I can see lowers it. Source: nisi, "リーチと通常副露の
 * 見えてるドラ枚数別の打点" (non-dealer 5,862 -> 4,822 for 0 -> 4 dora visible).
 */
export const RIICHI_RON_VALUE = { child: 5860, dealer: 8270, perDora: { child: 260, dealer: 320 }, perAka: { child: 230, dealer: 300 } }
/** Average points for an unreadable silent tenpai. */
export const DAMA_RON_VALUE = { child: 4200, dealer: 6000 }

/**
 * Chance per go-around that a tenpai opponent wins without my help: tsumo
 * (5.6-6% for a riichi) plus ron from the other two players (about 1.5% each
 * when they are not tenpai). Source: nisi, 鳳凰卓の基礎パラメータ (entry 425).
 */
export const OPP_WIN_HAZARD = { riichi: 0.085, open: 0.06, quiet: 0.075 }
/** Share of that hazard that is tsumo (I pay part of it even when folding). */
export const OPP_TSUMO_SHARE = 0.65

/**
 * How likely one opponent's discard is to be a given winning tile, relative to
 * my own draw. Against a riichi, people fold: a ryanmen is fed 1.2-1.9% per
 * player per turn against about 7% for the tsumo (nisi entry 438).
 */
export const RON_FACTOR = { riichi: 0.24, dama: 0.7, open: 0.35 }
/** Opponents discard a tile I could pon / chii about this readily. */
export const CALL_FACTOR = { pon: 0.8, chii: 0.8 }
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
/** After my riichi the others fold more: their win hazard is scaled by this. */
export const RIICHI_INTIMIDATION = 0.75

/** Being tenpai instead of noten at an exhaustive draw, on average. */
export const TENPAI_AT_DRAW_VALUE = 1750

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
  { id: 'best', max: 35 },
  { id: 'good', max: 130 },
  { id: 'inaccuracy', max: 380 },
  { id: 'mistake', max: 1000 },
  { id: 'blunder', max: Infinity },
] as const

export type GradeId = (typeof GRADES)[number]['id']
