/**
 * Everything the evaluator derives from an Observation before it starts
 * comparing moves: tile counts, which tiles are still live, the dora, how many
 * draws are left.
 */

import type { Observation } from '../engine/game'
import { type Kind, type TileId, EAST, countsOfTiles, doraOf, isAka, kindOf } from '../engine/tiles'
import type { Meld } from '../engine/yaku'
import { type Stakes, makeStakes } from './stakes'

export interface View {
  obs: Observation
  me: number
  /** Own concealed tiles as counts per kind. */
  counts: number[]
  melds: Meld[]
  meldCount: number
  /** 門前 menzen: no open melds. */
  menzen: boolean
  /** Copies of each kind I can see anywhere. */
  visible: number[]
  /** Copies of each kind I cannot see: wall, dead wall, or an opponent's hand. */
  live: number[]
  /** Total tiles I cannot see. */
  unseen: number
  /** Dora kinds, repeated when two indicators point at the same tile. */
  doraKinds: Kind[]
  /** Dora value of each kind (how many indicators point at it). */
  doraValue: number[]
  akaInHand: number
  jikaze: Kind
  bakaze: Kind
  isDealer: boolean
  /** 巡目 junme: which go-around this is for me, starting at 1. */
  turn: number
  /** How many more tiles I can expect to draw, this one excluded. */
  drawsLeft: number
  /** Kinds I have discarded (for フリテン furiten). */
  myDiscardKinds: Set<Kind>
  /** What points are worth given the score situation. */
  stakes: Stakes
}

export function makeView(obs: Observation): View {
  const me = obs.seat
  const counts = countsOfTiles(obs.hand)
  const melds = obs.melds[me]
  const visible = new Array<number>(34).fill(0)
  for (const t of obs.hand) visible[kindOf(t)]++
  for (let s = 0; s < 4; s++) {
    for (const m of obs.melds[s]) for (const t of m.tiles) visible[kindOf(t)]++
    for (const d of obs.discards[s]) if (!d.called) visible[kindOf(d.tile)]++
  }
  for (const t of obs.doraIndicators) visible[kindOf(t)]++
  const live = visible.map((v) => Math.max(0, 4 - v))
  const doraKinds = obs.doraIndicators.map((t) => doraOf(kindOf(t)))
  const doraValue = new Array<number>(34).fill(0)
  for (const k of doraKinds) doraValue[k]++
  const allMine: TileId[] = [...obs.hand, ...melds.flatMap((m) => m.tiles)]
  return {
    obs,
    me,
    counts,
    melds,
    meldCount: melds.length,
    menzen: melds.every((m) => m.type === 'ankan'),
    visible,
    live,
    unseen: live.reduce((a, b) => a + b, 0),
    doraKinds,
    doraValue,
    akaInHand: allMine.filter(isAka).length,
    jikaze: EAST + ((me - obs.dealer + 4) % 4),
    bakaze: obs.bakaze,
    isDealer: me === obs.dealer,
    turn: obs.discards[me].length + 1,
    drawsLeft: Math.floor(obs.wallRemaining / 4),
    myDiscardKinds: new Set(obs.discards[me].map((d) => kindOf(d.tile))),
    stakes: makeStakes(obs),
  }
}

/** Seat wind of any seat. */
export function jikazeOf(obs: Observation, seat: number): Kind {
  return EAST + ((seat - obs.dealer + 4) % 4)
}

/** 役牌 yakuhai for a seat: dragons, the round wind, the seat wind. */
export function isYakuhaiFor(obs: Observation, seat: number, k: Kind): boolean {
  return k >= 31 || k === obs.bakaze || k === jikazeOf(obs, seat)
}

/** Relative position names, from my seat. */
export function relativeSeat(me: number, seat: number): { jp: string; romaji: string; en: string } {
  const d = (seat - me + 4) % 4
  if (d === 1) return { jp: '下家', romaji: 'shimocha', en: 'player to your right' }
  if (d === 2) return { jp: '対面', romaji: 'toimen', en: 'player across' }
  if (d === 3) return { jp: '上家', romaji: 'kamicha', en: 'player to your left' }
  return { jp: '自分', romaji: 'jibun', en: 'you' }
}
