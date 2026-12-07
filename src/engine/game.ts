/**
 * One 局 kyoku (hand) of four-player riichi mahjong as a state machine.
 *
 * The round is always waiting for one of two things:
 *  - phase 'turn': the player to move has 14 tiles (or has just called) and
 *    must discard, declare 立直 riichi, kan, or win by ツモ tsumo;
 *  - phase 'call' / 'chankan': a tile is on offer and the players who can use
 *    it must each answer (ロン ron, ポン pon, チー chii, カン kan or pass).
 *
 * Rules: ありあり (喰いタン kuitan and 後付け atozuke allowed), one 赤ドラ per
 * suit, 一発 ippatsu, 裏ドラ uradora, multiple ron. No abortive draws, no 包
 * pao, no 流し満貫 nagashi mangan.
 */

import { Rng } from './rng'
import { shanten, waitsOf } from './shanten'
import { type Kind, type TileId, EAST, countsOfTiles, doraOf, isAka, kindOf } from './tiles'
import { type Meld, type Payment, type WinResult, evaluateWin, payment } from './yaku'

export interface DiscardEntry {
  tile: TileId
  /** ツモ切り tsumogiri: the tile just drawn was discarded untouched. */
  tsumogiri: boolean
  /** This discard declared riichi. */
  riichi: boolean
  /** Another player called this tile, so it left the pond. */
  called: boolean
  /** Position in the round's global discard order. */
  index: number
}

export interface PlayerState {
  hand: TileId[]
  melds: Meld[]
  discards: DiscardEntry[]
  riichi: 0 | 1 | 2
  /** Global discard index of the riichi declaration, or -1. */
  riichiIndex: number
  ippatsu: boolean
  /** 同巡フリテン: passed up a winning tile since the last own discard. */
  tempFuriten: boolean
  /** リーチ後フリテン: passed up a winning tile after riichi. */
  riichiFuriten: boolean
  score: number
}

export type TurnAction =
  | { type: 'discard'; tile: TileId; riichi?: boolean }
  | { type: 'tsumo' }
  | { type: 'ankan'; kind: Kind }
  | { type: 'kakan'; tile: TileId }

export type CallAction =
  | { type: 'pass' }
  | { type: 'ron' }
  | { type: 'pon'; tiles: [TileId, TileId] }
  | { type: 'chii'; tiles: [TileId, TileId] }
  | { type: 'minkan' }

export interface TurnOptions {
  seat: number
  drawn: TileId | null
  /** Tiles that may be discarded (after a call, 喰い替え kuikae is excluded). */
  discards: TileId[]
  /** Discards that leave the hand tenpai and may declare riichi. */
  riichiDiscards: TileId[]
  canTsumo: boolean
  ankan: Kind[]
  kakan: TileId[]
}

export interface CallOptions {
  seat: number
  tile: TileId
  from: number
  ron: boolean
  pon: [TileId, TileId][]
  chii: [TileId, TileId][]
  minkan: boolean
}

export interface WinInfo {
  seat: number
  /** Seat that dealt in, or null for tsumo. */
  from: number | null
  winTile: TileId
  result: WinResult
  payment: Payment
  hand: TileId[]
  melds: Meld[]
}

export interface RoundResult {
  type: 'tsumo' | 'ron' | 'ryuukyoku'
  wins: WinInfo[]
  /** At an exhaustive draw: who was tenpai. */
  tenpai: boolean[]
  deltas: number[]
  uraIndicators: TileId[]
}

export interface RoundOptions {
  seed: number
  dealer?: number
  /** 場風 bakaze as a tile kind (EAST or SOUTH). */
  bakaze?: Kind
  honba?: number
  kyoutaku?: number
  scores?: number[]
  /** Fixed wall for tests: 136 tiles, drawn from the end. */
  wall?: TileId[]
  /** Where this hand sits in a 半荘 hanchan, when it is part of one. */
  match?: MatchContext
}

/** What a player knows about the match a hand belongs to. */
export interface MatchContext {
  /** 0-7: East 1 ... South 4. */
  kyoku: number
  /** Seat that was dealer in East 1 (it also wins ties in the final ranking). */
  firstDealer: number
}

/** What one seat is allowed to know. This is the only input the AI gets. */
export interface Observation {
  seat: number
  hand: TileId[]
  drawn: TileId | null
  melds: Meld[][]
  discards: DiscardEntry[][]
  riichi: (0 | 1 | 2)[]
  riichiIndex: number[]
  scores: number[]
  dealer: number
  bakaze: Kind
  honba: number
  kyoutaku: number
  doraIndicators: TileId[]
  wallRemaining: number
  discardCount: number
  firstTurn: boolean
  /** Own furiten state that does not follow from the discards alone. */
  tempFuriten: boolean
  riichiFuriten: boolean
  ippatsu: boolean
  kuikae: Kind[]
  /** Set when the hand is part of a hanchan. */
  match: MatchContext | null
}

export class Round {
  players: PlayerState[]
  wall: TileId[]
  rinshan: TileId[]
  doraIndicators: TileId[]
  private hiddenDora: TileId[]
  private uraDora: TileId[]
  dealer: number
  bakaze: Kind
  honba: number
  kyoutaku: number
  turn: number
  phase: 'turn' | 'call' | 'chankan' | 'end' = 'turn'
  drawn: TileId | null = null
  lastDiscard: { seat: number; tile: TileId } | null = null
  discardCount = 0
  /** No call has been made yet (needed for ダブル立直, 天和, 地和). */
  uninterrupted = true
  private afterKan = false
  private kuikae: Kind[] = []
  private pendingRiichi = -1
  private pendingKakan: { seat: number; tile: TileId } | null = null
  private pendingCalls: CallOptions[] = []
  private waitsCache: (Kind[] | null)[] = [null, null, null, null]
  kanCount = 0
  result: RoundResult | null = null
  readonly seed: number

  readonly match: MatchContext | null

  constructor(opts: RoundOptions) {
    this.seed = opts.seed
    this.match = opts.match ?? null
    const rng = new Rng(opts.seed)
    this.dealer = opts.dealer ?? rng.int(4)
    this.bakaze = opts.bakaze ?? EAST
    this.honba = opts.honba ?? 0
    this.kyoutaku = opts.kyoutaku ?? 0
    const scores = opts.scores ?? [25000, 25000, 25000, 25000]
    const wall = opts.wall ? [...opts.wall] : rng.shuffle(Array.from({ length: 136 }, (_, i) => i))
    // Dead wall: 4 rinshan, 5 dora indicators, 5 ura indicators.
    this.rinshan = wall.splice(0, 4)
    this.hiddenDora = wall.splice(0, 5)
    this.uraDora = wall.splice(0, 5)
    this.doraIndicators = [this.hiddenDora.shift()!]
    this.wall = wall
    this.players = scores.map((score) => ({
      hand: [],
      melds: [],
      discards: [],
      riichi: 0,
      riichiIndex: -1,
      ippatsu: false,
      tempFuriten: false,
      riichiFuriten: false,
      score,
    }))
    for (let i = 0; i < 13; i++) {
      for (let s = 0; s < 4; s++) this.players[(this.dealer + s) % 4].hand.push(this.wall.pop()!)
    }
    for (const p of this.players) p.hand.sort((a, b) => a - b)
    this.turn = this.dealer
    this.draw()
  }

  // ---------------------------------------------------------------- queries

  jikaze(seat: number): Kind {
    return EAST + ((seat - this.dealer + 4) % 4)
  }

  isMenzen(seat: number): boolean {
    return this.players[seat].melds.every((m) => m.type === 'ankan')
  }

  /** Winning tile kinds of a seat's hand when it is not holding a drawn tile. */
  waits(seat: number): Kind[] {
    const cached = this.waitsCache[seat]
    if (cached) return cached
    const p = this.players[seat]
    let hand = p.hand
    if (seat === this.turn && this.phase === 'turn' && this.drawn !== null) {
      hand = hand.filter((t) => t !== this.drawn)
    }
    const w = hand.length % 3 === 1 ? waitsOf(countsOfTiles(hand), p.melds.length) : []
    this.waitsCache[seat] = w
    return w
  }

  isFuriten(seat: number): boolean {
    const p = this.players[seat]
    if (p.tempFuriten || p.riichiFuriten) return true
    const w = this.waits(seat)
    return p.discards.some((d) => w.includes(kindOf(d.tile)))
  }

  private countDora(seat: number, extra: TileId | null): { dora: number; aka: number; ura: number } {
    const p = this.players[seat]
    const tiles = [...p.hand, ...p.melds.flatMap((m) => m.tiles)]
    if (extra !== null) tiles.push(extra)
    let dora = 0
    let aka = 0
    let ura = 0
    const doraKinds = this.doraIndicators.map((t) => doraOf(kindOf(t)))
    const uraKinds = this.uraDora.slice(0, this.doraIndicators.length).map((t) => doraOf(kindOf(t)))
    for (const t of tiles) {
      const k = kindOf(t)
      for (const d of doraKinds) if (d === k) dora++
      for (const d of uraKinds) if (d === k) ura++
      if (isAka(t)) aka++
    }
    return { dora, aka, ura }
  }

  /** Score a win for `seat` on `tile`. `tsumo` wins use the tile already in hand. */
  evaluate(seat: number, tile: TileId, tsumo: boolean, chankan = false): WinResult | null {
    const p = this.players[seat]
    const counts = countsOfTiles(p.hand)
    if (!tsumo) counts[kindOf(tile)]++
    const { dora, aka, ura } = this.countDora(seat, tsumo ? null : tile)
    return evaluateWin({
      hand: counts,
      melds: p.melds,
      winKind: kindOf(tile),
      tsumo,
      riichi: p.riichi,
      ippatsu: p.ippatsu,
      rinshan: tsumo && this.afterKan,
      chankan,
      lastTile: this.wall.length === 0,
      firstTurn: this.uninterrupted && p.discards.length === 0,
      bakaze: this.bakaze,
      jikaze: this.jikaze(seat),
      dora,
      aka,
      ura,
    })
  }

  turnOptions(): TurnOptions {
    if (this.phase !== 'turn') throw new Error('not in turn phase')
    const seat = this.turn
    const p = this.players[seat]
    const counts = countsOfTiles(p.hand)
    const canTsumo =
      this.drawn !== null && shanten(counts, p.melds.length) === -1 && this.evaluate(seat, this.drawn, true) !== null

    let discards: TileId[]
    if (p.riichi) discards = this.drawn !== null ? [this.drawn] : []
    else discards = p.hand.filter((t) => !this.kuikae.includes(kindOf(t)))

    const riichiDiscards: TileId[] = []
    if (!p.riichi && this.isMenzen(seat) && p.score >= 1000 && this.wall.length >= 4 && this.drawn !== null) {
      const tried = new Map<string, boolean>()
      for (const t of p.hand) {
        const key = `${kindOf(t)}`
        let ok = tried.get(key)
        if (ok === undefined) {
          counts[kindOf(t)]--
          ok = shanten(counts, p.melds.length) === 0
          counts[kindOf(t)]++
          tried.set(key, ok)
        }
        if (ok) riichiDiscards.push(t)
      }
    }

    const ankan: Kind[] = []
    const kakan: TileId[] = []
    const canKan = this.drawn !== null && this.kanCount < 4 && this.wall.length > 0 && !p.riichi
    if (canKan) {
      for (let k = 0; k < 34; k++) if (counts[k] === 4) ankan.push(k)
      for (const m of p.melds) {
        if (m.type !== 'pon') continue
        const k = kindOf(m.tiles[0])
        const t = p.hand.find((x) => kindOf(x) === k)
        if (t !== undefined) kakan.push(t)
      }
    }
    return { seat, drawn: this.drawn, discards, riichiDiscards, canTsumo, ankan, kakan }
  }

  /** The players who may act on the tile on offer, in turn order from the discarder. */
  callOptions(): CallOptions[] {
    if (this.phase !== 'call' && this.phase !== 'chankan') throw new Error('not in call phase')
    return this.pendingCalls
  }

  observe(seat: number): Observation {
    const p = this.players[seat]
    return {
      seat,
      hand: [...p.hand],
      drawn: seat === this.turn && this.phase === 'turn' ? this.drawn : null,
      melds: this.players.map((q) => q.melds.map((m) => ({ ...m, tiles: [...m.tiles] }))),
      discards: this.players.map((q) => q.discards.map((d) => ({ ...d }))),
      riichi: this.players.map((q) => q.riichi),
      riichiIndex: this.players.map((q) => q.riichiIndex),
      scores: this.players.map((q) => q.score),
      dealer: this.dealer,
      bakaze: this.bakaze,
      honba: this.honba,
      kyoutaku: this.kyoutaku,
      doraIndicators: [...this.doraIndicators],
      wallRemaining: this.wall.length,
      discardCount: this.discardCount,
      firstTurn: this.uninterrupted && p.discards.length === 0,
      tempFuriten: p.tempFuriten,
      riichiFuriten: p.riichiFuriten,
      ippatsu: p.ippatsu,
      kuikae: seat === this.turn ? [...this.kuikae] : [],
      match: this.match,
    }
  }

  // ---------------------------------------------------------------- actions

  playTurn(action: TurnAction): void {
    if (this.phase !== 'turn') throw new Error('not in turn phase')
    const seat = this.turn
    const p = this.players[seat]
    const opts = this.turnOptions()

    if (action.type === 'tsumo') {
      if (!opts.canTsumo) throw new Error('illegal tsumo')
      this.endByTsumo(seat)
      return
    }

    if (action.type === 'ankan') {
      if (!opts.ankan.includes(action.kind)) throw new Error('illegal ankan')
      const tiles = p.hand.filter((t) => kindOf(t) === action.kind)
      p.hand = p.hand.filter((t) => kindOf(t) !== action.kind)
      p.melds.push({ type: 'ankan', tiles, called: null, from: null })
      this.afterCall()
      this.kanDraw(seat)
      return
    }

    if (action.type === 'kakan') {
      if (!opts.kakan.includes(action.tile)) throw new Error('illegal kakan')
      const k = kindOf(action.tile)
      const meld = p.melds.find((m) => m.type === 'pon' && kindOf(m.tiles[0]) === k)!
      p.hand = p.hand.filter((t) => t !== action.tile)
      meld.type = 'kakan'
      meld.tiles.push(action.tile)
      this.waitsCache[seat] = null
      this.drawn = null
      // 槍槓 chankan: the added tile can be robbed.
      this.pendingKakan = { seat, tile: action.tile }
      this.pendingCalls = []
      for (let i = 1; i < 4; i++) {
        const s = (seat + i) % 4
        if (this.canRon(s, action.tile, true)) {
          this.pendingCalls.push({ seat: s, tile: action.tile, from: seat, ron: true, pon: [], chii: [], minkan: false })
        }
      }
      if (this.pendingCalls.length > 0) this.phase = 'chankan'
      else this.finishKakan()
      return
    }

    // discard
    const tile = action.tile
    if (!opts.discards.includes(tile)) throw new Error(`illegal discard ${tile}`)
    if (action.riichi && !opts.riichiDiscards.includes(tile)) throw new Error('illegal riichi')
    const tsumogiri = tile === this.drawn
    p.hand = p.hand.filter((t) => t !== tile)
    p.hand.sort((a, b) => a - b)
    p.discards.push({ tile, tsumogiri, riichi: !!action.riichi, called: false, index: this.discardCount })
    p.tempFuriten = false
    p.ippatsu = false
    if (action.riichi) {
      p.riichi = this.uninterrupted && p.discards.length === 1 ? 2 : 1
      p.riichiIndex = this.discardCount
      p.ippatsu = true
      this.pendingRiichi = seat
    }
    this.discardCount++
    this.drawn = null
    this.afterKan = false
    this.kuikae = []
    this.waitsCache[seat] = null
    this.lastDiscard = { seat, tile }

    this.pendingCalls = []
    const k = kindOf(tile)
    const lastTile = this.wall.length === 0
    for (let i = 1; i < 4; i++) {
      const s = (seat + i) % 4
      const q = this.players[s]
      const ron = this.canRon(s, tile, false)
      const pon: [TileId, TileId][] = []
      const chii: [TileId, TileId][] = []
      let minkan = false
      if (!q.riichi && !lastTile) {
        const same = q.hand.filter((t) => kindOf(t) === k)
        if (same.length >= 2) {
          for (const pair of distinctPairs(same)) pon.push(pair)
          if (same.length === 3 && this.kanCount < 4) minkan = true
        }
        if (i === 1 && k < 27) {
          const n = k % 9
          const shapes: [number, number][] = []
          if (n >= 2) shapes.push([k - 2, k - 1])
          if (n >= 1 && n <= 7) shapes.push([k - 1, k + 1])
          if (n <= 6) shapes.push([k + 1, k + 2])
          for (const [a, b] of shapes) {
            const as = q.hand.filter((t) => kindOf(t) === a)
            const bs = q.hand.filter((t) => kindOf(t) === b)
            if (!as.length || !bs.length) continue
            // 喰い替え kuikae: the called tile, and the far end of the run, may not be discarded.
            const banned = [k]
            if (a === k + 1 && (k % 9) + 3 <= 8) banned.push(k + 3)
            if (b === k - 1 && (k % 9) - 3 >= 0) banned.push(k - 3)
            for (const ta of akaVariants(as)) {
              for (const tb of akaVariants(bs)) {
                const rest = q.hand.filter((t) => t !== ta && t !== tb)
                if (rest.some((t) => !banned.includes(kindOf(t)))) chii.push([ta, tb])
              }
            }
          }
        }
      }
      if (ron || pon.length || chii.length || minkan) {
        this.pendingCalls.push({ seat: s, tile, from: seat, ron, pon, chii, minkan })
      }
    }
    if (this.pendingCalls.length > 0) this.phase = 'call'
    else this.afterDiscardPassed()
  }

  /**
   * Answer the tile on offer. `responses[seat]` defaults to pass. Ron beats
   * pon and kan, which beat chii.
   */
  resolveCalls(responses: Partial<Record<number, CallAction>>): void {
    if (this.phase !== 'call' && this.phase !== 'chankan') throw new Error('not in call phase')
    const options = this.pendingCalls
    const offered = this.phase === 'chankan' ? this.pendingKakan! : this.lastDiscard!
    const ronners = options.filter((o) => o.ron && responses[o.seat]?.type === 'ron')
    if (ronners.length > 0) {
      this.endByRon(
        ronners.map((o) => o.seat),
        offered.seat,
        offered.tile,
        this.phase === 'chankan',
      )
      return
    }
    // Everyone who let a winning tile go is now furiten.
    this.markFuriten(offered.seat, offered.tile)

    if (this.phase === 'chankan') {
      this.finishKakan()
      return
    }

    const taker =
      options.find((o) => {
        const r = responses[o.seat]
        return r && (r.type === 'pon' || r.type === 'minkan')
      }) ?? options.find((o) => responses[o.seat]?.type === 'chii')
    if (!taker) {
      this.afterDiscardPassed()
      return
    }
    const r = responses[taker.seat]!
    this.settleRiichi()
    const seat = taker.seat
    const p = this.players[seat]
    const tile = offered.tile
    const k = kindOf(tile)
    const pond = this.players[offered.seat].discards
    pond[pond.length - 1].called = true

    if (r.type === 'pon') {
      if (!taker.pon.some((x) => samePair(x, r.tiles))) throw new Error('illegal pon')
      p.hand = p.hand.filter((t) => !r.tiles.includes(t))
      p.melds.push({ type: 'pon', tiles: [...r.tiles, tile], called: tile, from: offered.seat })
      this.afterCall()
      this.kuikae = [k]
      this.turn = seat
      this.drawn = null
      this.phase = 'turn'
    } else if (r.type === 'chii') {
      if (!taker.chii.some((x) => samePair(x, r.tiles))) throw new Error('illegal chii')
      p.hand = p.hand.filter((t) => !r.tiles.includes(t))
      p.melds.push({ type: 'chii', tiles: [...r.tiles, tile].sort((a, b) => a - b), called: tile, from: offered.seat })
      this.afterCall()
      const [a, b] = r.tiles.map(kindOf).sort((x, y) => x - y)
      this.kuikae = [k]
      if (a === k + 1 && (k % 9) + 3 <= 8) this.kuikae.push(k + 3)
      if (b === k - 1 && (k % 9) - 3 >= 0) this.kuikae.push(k - 3)
      this.turn = seat
      this.drawn = null
      this.phase = 'turn'
    } else if (r.type === 'minkan') {
      if (!taker.minkan) throw new Error('illegal kan')
      const tiles = p.hand.filter((t) => kindOf(t) === k)
      p.hand = p.hand.filter((t) => kindOf(t) !== k)
      p.melds.push({ type: 'minkan', tiles: [...tiles, tile], called: tile, from: offered.seat })
      this.afterCall()
      this.turn = seat
      this.kanDraw(seat)
    }
  }

  // ---------------------------------------------------------------- internals

  private canRon(seat: number, tile: TileId, chankan: boolean): boolean {
    if (!this.waits(seat).includes(kindOf(tile))) return false
    if (this.isFuriten(seat)) return false
    return this.evaluate(seat, tile, false, chankan) !== null
  }

  private markFuriten(from: number, tile: TileId): void {
    const k = kindOf(tile)
    for (let s = 0; s < 4; s++) {
      if (s === from) continue
      if (!this.waits(s).includes(k)) continue
      const p = this.players[s]
      p.tempFuriten = true
      if (p.riichi) p.riichiFuriten = true
    }
  }

  private settleRiichi(): void {
    if (this.pendingRiichi < 0) return
    this.players[this.pendingRiichi].score -= 1000
    this.kyoutaku++
    this.pendingRiichi = -1
  }

  private afterCall(): void {
    this.uninterrupted = false
    for (const q of this.players) q.ippatsu = false
    this.waitsCache = [null, null, null, null]
  }

  private afterDiscardPassed(): void {
    this.settleRiichi()
    if (this.lastDiscard) this.markFuriten(this.lastDiscard.seat, this.lastDiscard.tile)
    if (this.wall.length === 0) {
      this.endByDraw()
      return
    }
    this.turn = (this.turn + 1) % 4
    this.draw()
  }

  private draw(): void {
    const tile = this.wall.pop()!
    this.players[this.turn].hand.push(tile)
    this.drawn = tile
    this.afterKan = false
    this.kuikae = []
    this.phase = 'turn'
  }

  private kanDraw(seat: number): void {
    this.kanCount++
    const next = this.hiddenDora.shift()
    if (next !== undefined) this.doraIndicators.push(next)
    // The dead wall is topped up from the far end of the live wall.
    this.wall.shift()
    const tile = this.rinshan.pop()!
    this.players[seat].hand.push(tile)
    this.drawn = tile
    this.afterKan = true
    this.kuikae = []
    this.waitsCache[seat] = null
    this.phase = 'turn'
  }

  private finishKakan(): void {
    const seat = this.pendingKakan!.seat
    this.pendingKakan = null
    this.afterCall()
    this.kanDraw(seat)
  }

  private endByTsumo(seat: number): void {
    const p = this.players[seat]
    const tile = this.drawn!
    const result = this.evaluate(seat, tile, true)!
    const pay = payment(result.base, seat === this.dealer, true, this.honba)
    const deltas = [0, 0, 0, 0]
    for (let s = 0; s < 4; s++) {
      if (s === seat) continue
      const amount = s === this.dealer ? pay.tsumoDealer : pay.tsumoOther
      deltas[s] -= amount
      deltas[seat] += amount
    }
    deltas[seat] += this.kyoutaku * 1000
    this.kyoutaku = 0
    this.finish({
      type: 'tsumo',
      wins: [{ seat, from: null, winTile: tile, result, payment: pay, hand: [...p.hand], melds: p.melds }],
      tenpai: [false, false, false, false],
      deltas,
      uraIndicators: p.riichi ? this.uraDora.slice(0, this.doraIndicators.length) : [],
    })
  }

  private endByRon(seats: number[], from: number, tile: TileId, chankan: boolean): void {
    const deltas = [0, 0, 0, 0]
    const wins: WinInfo[] = []
    // A riichi declared on the winning tile never completes: no stick is paid.
    this.pendingRiichi = -1
    let first = true
    let anyRiichi = false
    for (const seat of seats) {
      const p = this.players[seat]
      const result = this.evaluate(seat, tile, false, chankan)!
      const pay = payment(result.base, seat === this.dealer, false, first ? this.honba : 0)
      deltas[from] -= pay.ron
      deltas[seat] += pay.ron
      if (first) {
        deltas[seat] += this.kyoutaku * 1000
        this.kyoutaku = 0
      }
      if (p.riichi) anyRiichi = true
      wins.push({ seat, from, winTile: tile, result, payment: pay, hand: [...p.hand, tile], melds: p.melds })
      first = false
    }
    this.finish({
      type: 'ron',
      wins,
      tenpai: [false, false, false, false],
      deltas,
      uraIndicators: anyRiichi ? this.uraDora.slice(0, this.doraIndicators.length) : [],
    })
  }

  private endByDraw(): void {
    const tenpai = this.players.map((p) => shanten(countsOfTiles(p.hand), p.melds.length) === 0)
    const n = tenpai.filter(Boolean).length
    const deltas = [0, 0, 0, 0]
    if (n > 0 && n < 4) {
      for (let s = 0; s < 4; s++) deltas[s] = tenpai[s] ? 3000 / n : -3000 / (4 - n)
    }
    this.finish({ type: 'ryuukyoku', wins: [], tenpai, deltas, uraIndicators: [] })
  }

  private finish(result: RoundResult): void {
    for (let s = 0; s < 4; s++) this.players[s].score += result.deltas[s]
    this.result = result
    this.phase = 'end'
    this.pendingCalls = []
  }
}

function akaVariants(tiles: TileId[]): TileId[] {
  const aka = tiles.find(isAka)
  const plain = tiles.find((t) => !isAka(t))
  const out: TileId[] = []
  if (plain !== undefined) out.push(plain)
  if (aka !== undefined) out.push(aka)
  return out
}

function distinctPairs(same: TileId[]): [TileId, TileId][] {
  const aka = same.find(isAka)
  const plain = same.filter((t) => !isAka(t))
  const out: [TileId, TileId][] = []
  if (plain.length >= 2) out.push([plain[0], plain[1]])
  if (aka !== undefined && plain.length >= 1) out.push([aka, plain[0]])
  return out
}

function samePair(a: [TileId, TileId], b: [TileId, TileId]): boolean {
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0])
}
