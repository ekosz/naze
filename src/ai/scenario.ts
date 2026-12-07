/**
 * Build an Observation by hand, for tests, drills and worked examples.
 * Everything not given is filled with a quiet, plausible table.
 */

import type { DiscardEntry, Observation, TurnOptions } from '../engine/game'
import { Rng } from '../engine/rng'
import { shanten } from '../engine/shanten'
import { type Kind, type TileId, EAST, countsOfTiles, kindOf, parseTiles } from '../engine/tiles'
import type { Meld, MeldType } from '../engine/yaku'

export interface ScenarioSpec {
  /** My 14 tiles (or 11, 8 ... with melds), e.g. "123m456p789s1122z5m". The last tile is the draw. */
  hand: string
  /** My open melds, e.g. ["pon:555z", "chii:234m"]. */
  melds?: string[]
  /** Dora indicators, e.g. "3p". */
  indicators?: string
  /** My seat 0-3 and the dealer's seat. */
  seat?: number
  dealer?: number
  bakaze?: Kind
  /** Discards by seat, in order. A tile followed by "*" declared riichi. */
  discards?: Partial<Record<number, string>>
  /** Other players' melds by seat. */
  otherMelds?: Partial<Record<number, string[]>>
  /** Go-around number; pads the ponds with honors if they are shorter. */
  turn?: number
  scores?: number[]
  wallRemaining?: number
  /** Part of a hanchan: 0-7 for East 1 ... South 4 (the dealer of East 1 is taken from `dealer`). */
  kyoku?: number
}

function parseMeld(s: string, used: Set<TileId>, from: number): Meld {
  const [type, tiles] = s.split(':') as [MeldType, string]
  const ids = parseTiles(tiles, used)
  return { type, tiles: ids, called: type === 'ankan' ? null : ids[ids.length - 1], from: type === 'ankan' ? null : from }
}

export function scenario(spec: ScenarioSpec): { obs: Observation; opts: TurnOptions } {
  const used = new Set<TileId>()
  const seat = spec.seat ?? 0
  const dealer = spec.dealer ?? 0
  const hand = parseTiles(spec.hand, used)
  if (hand.length % 3 !== 2) throw new Error(`scenario hand must have 14, 11, 8 ... tiles: ${spec.hand}`)
  const melds: Meld[][] = [[], [], [], []]
  for (const m of spec.melds ?? []) melds[seat].push(parseMeld(m, used, (seat + 3) % 4))
  for (const [s, list] of Object.entries(spec.otherMelds ?? {})) {
    for (const m of list ?? []) melds[Number(s)].push(parseMeld(m, used, (Number(s) + 3) % 4))
  }
  const doraIndicators = parseTiles(spec.indicators ?? '1z', used)

  const discards: DiscardEntry[][] = [[], [], [], []]
  const riichi: (0 | 1 | 2)[] = [0, 0, 0, 0]
  const riichiIndex = [-1, -1, -1, -1]
  const parsed: { tile: TileId; riichi: boolean }[][] = [[], [], [], []]
  for (let s = 0; s < 4; s++) {
    const text = spec.discards?.[s] ?? ''
    // split into tokens "5m", "5m*"
    const re = /(\d+)([mpsz])/g
    let m: RegExpExecArray | null
    let lastEnd = 0
    while ((m = re.exec(text))) {
      const digits = m[1]
      for (let i = 0; i < digits.length; i++) {
        const [id] = parseTiles(digits[i] + m[2], used)
        parsed[s].push({ tile: id, riichi: false })
      }
      lastEnd = re.lastIndex
      if (text[lastEnd] === '*') {
        parsed[s][parsed[s].length - 1].riichi = true
        re.lastIndex = lastEnd + 1
      }
    }
  }
  const rounds = Math.max(spec.turn ? spec.turn - 1 : 0, ...parsed.map((p) => p.length))
  // Pad short ponds with the sort of tiles people throw first, so the number
  // of unseen tiles matches the go-around.
  const rng = new Rng(hand.reduce((x, t) => x * 31 + t, 7) >>> 0)
  const junk = (k: Kind): number => (k >= 27 ? 0 : k % 9 === 0 || k % 9 === 8 ? 1 : k % 9 === 1 || k % 9 === 7 ? 2 : 3)
  const pool = rng
    .shuffle(Array.from({ length: 136 }, (_, i) => i).filter((t) => !used.has(t)))
    .sort((x, y) => junk(kindOf(x)) - junk(kindOf(y)))
  const riichiSeats = parsed.map((p) => p.some((d) => d.riichi))
  for (let s = 0; s < 4; s++) {
    const want = s === seat ? (spec.turn ? spec.turn - 1 : 0) : rounds
    // Never pad after a riichi declaration: those tiles would change what is safe.
    while (parsed[s].length < want && !riichiSeats[s] && pool.length) {
      const tile = pool.shift()!
      used.add(tile)
      parsed[s].unshift({ tile, riichi: false })
    }
  }
  // Interleave by go-around, starting from the dealer, so indices are realistic.
  let index = 0
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < 4; i++) {
      const s = (dealer + i) % 4
      const d = parsed[s][r]
      if (!d) continue
      if (s === seat && r >= (spec.turn ? spec.turn - 1 : rounds)) continue
      discards[s].push({ tile: d.tile, tsumogiri: false, riichi: d.riichi, called: false, index })
      if (d.riichi) {
        riichi[s] = 1
        riichiIndex[s] = index
      }
      index++
    }
  }
  const seen = hand.length + melds.flat().reduce((n, m) => n + m.tiles.length, 0)
  const wallRemaining = spec.wallRemaining ?? Math.max(0, 70 - index - (seat === dealer ? 1 : 0) - 0 * seen)
  const obs: Observation = {
    seat,
    hand,
    drawn: hand[hand.length - 1],
    melds,
    discards,
    riichi,
    riichiIndex,
    scores: (spec.scores ?? [25000, 25000, 25000, 25000]).map((sc, i) => sc - (riichi[i] ? 1000 : 0)),
    dealer,
    bakaze: spec.bakaze ?? (spec.kyoku !== undefined && spec.kyoku >= 4 ? EAST + 1 : EAST),
    honba: 0,
    kyoutaku: riichi.filter((r) => r > 0).length,
    doraIndicators,
    wallRemaining,
    discardCount: index,
    firstTurn: false,
    tempFuriten: false,
    riichiFuriten: false,
    ippatsu: false,
    kuikae: [],
    match: spec.kyoku === undefined ? null : { kyoku: spec.kyoku, firstDealer: (dealer - (spec.kyoku % 4) + 4) % 4 },
  }
  const menzen = melds[seat].every((m) => m.type === 'ankan')
  const counts = countsOfTiles(hand)
  const riichiDiscards: TileId[] = []
  if (menzen && wallRemaining >= 4) {
    for (const t of hand) {
      counts[kindOf(t)]--
      if (shanten(counts, melds[seat].length) === 0) riichiDiscards.push(t)
      counts[kindOf(t)]++
    }
  }
  const opts: TurnOptions = {
    seat,
    drawn: obs.drawn,
    discards: [...hand],
    riichiDiscards,
    canTsumo: shanten(counts, melds[seat].length) === -1,
    ankan: riichi[seat] ? [] : counts.flatMap((c, k) => (c === 4 ? [k] : [])),
    kakan: melds[seat].flatMap((m) => {
      if (m.type !== 'pon') return []
      const t = hand.find((x) => kindOf(x) === kindOf(m.tiles[0]))
      return t === undefined ? [] : [t]
    }),
  }
  return { obs, opts }
}
