/**
 * Offence model: how often a hand wins and what it wins.
 *
 * A hand is a node. Its children are the hands it becomes after drawing one of
 * its 受け入れ ukeire (a tile that lowers 向聴 shanten) and making the best
 * discard. A tenpai hand is a leaf, scored with the real yaku engine on each
 * wait. For every node we carry three curves indexed by "draws I still have":
 *
 *   f[t]  probability of winning
 *   h[t]  expected points won
 *   tp[t] probability of sitting tenpai (unwon) when the draws run out
 *
 * so the answer for any point in the hand is a table lookup. Each go-around is
 * first survived (an opponent may win: `sigma`) and then drawn.
 *
 * Far from tenpai the tree is narrowed to the likeliest draws at each depth
 * (a beam), each standing in for the rest in proportion. Nothing here is
 * sampled, so the same position always gets the same numbers.
 */

import { shanten, shantenStandard } from '../engine/shanten'
import { type Kind, isHonor, isYaochuu } from '../engine/tiles'
import { type Meld, type WinResult, type YakuId, basePoints, decompose, evaluateWin, payment } from '../engine/yaku'
import { CALL_FACTOR, FOLD_WHEN_THREATENED, RIICHI_BONUS_HAN, RON_FACTOR, RON_TILE_BIAS, TUNING } from './params'
import type { Stakes } from './stakes'

/** riichi: closed, will riichi when tenpai. dama: closed, stays silent. open: will call. */
export type Mode = 'riichi' | 'dama' | 'open'

export interface LeafWait {
  kind: Kind
  /** Copies I cannot see. */
  live: number
  /** Points if won by ron / tsumo (0 = no yaku that way). */
  ron: number
  tsumo: number
  result: WinResult | null
}

export interface Node {
  shanten: number
  /** 受け入れ ukeire: live tiles that advance the hand. */
  ukeire: number
  accept: Kind[]
  f: Float64Array
  h: Float64Array
  tp: Float64Array
  /** Expected riichi sticks (points) paid and not won back. */
  st: Float64Array
  /** Expected points lost dealing in while the hand keeps going. */
  rk: Float64Array
  /** Tenpai only. */
  waits: LeafWait[]
  furiten: boolean
  /** Share of this hand's wins that include each yaku. */
  yaku: Map<YakuId, number>
  /** Average han of a win, and how many of them are dora (red fives included). For the explanation only. */
  han: number
  dora: number
  /** Share of this hand's expected winnings that come from 国士無双 kokushi. */
  kokushiPts: number
  /** Average ukeire one step later (for tenpai children: live winning tiles). */
  nextUkeire: number
  /** Share of the next step that is 良形 ryoukei (a wait or shape of 6+ tiles). */
  goodShape: number
  /** Chance per draw that the hand advances (or, when tenpai, wins). */
  q: number
  /** Kinds this hand would pon from a closed hand. */
  ponKinds: Kind[]
}

export interface OffenseCtx {
  /** My 14 tiles before the discard under study: draws beyond these use up live tiles. */
  root: number[]
  live: number[]
  unseen: number
  melds: Meld[]
  mode: Mode
  /** Closed now, but planning to call: leaves are scored with one set opened. */
  fakeOpen: boolean
  /**
   * Closed, and played as an ordinary hand (four sets and a pair) whatever
   * its count as 七対子 chiitoitsu or 国士無双 kokushi: only draws that bring
   * the ordinary hand closer are followed.
   */
  ordinary?: boolean
  /** Draws I still expect to make. */
  draws: number
  /** sigma[i]: chance that no opponent wins during go-around i (0 = the next one). */
  sigma: number[]
  /** threat[i]: chance that an opponent newly becomes a threat during go-around i. */
  threat: number[]
  /** pushCost[i]: expected points lost by throwing one unchosen tile in go-around i. */
  pushCost: number[]
  /** The part of pushCost that comes from players who are already threats. */
  baseCost: number
  /** sigma and pushCost as they are once I am in riichi and the others are folding. */
  riichiSigma: number[]
  riichiPushCost: number[]
  /** Chance that the tile behind pushCost / baseCost / riichiPushCost deals in at all. */
  pushProb: number[]
  baseProb: number
  riichiPushProb: number[]
  /** Riichi is being declared with this discard: the hand cannot fold. */
  committed: boolean
  /** Points for being tenpai at an exhaustive draw. */
  tenpaiValue: number
  /** What a riichi stick is worth. */
  stick: number
  /** What points are worth given the score situation. */
  stakes: Stakes
  bakaze: Kind
  jikaze: Kind
  isDealer: boolean
  honba: number
  /** Points on the table that the winner collects (供託 kyoutaku riichi sticks). */
  pot: number
  doraValue: number[]
  /** Dora and aka already locked into melds, plus aka in the concealed hand. */
  meldDora: number
  aka: number
  myDiscards: Set<Kind>
  /** How many draws to follow at each depth. */
  beam: number[]
  cache: Map<string, Node>
  /**
   * For a closed hand: the same hand played open. Lets a node take a ポン pon
   * of a 役牌 yakuhai pair when that beats staying closed.
   */
  pon?: OffenseCtx
  yakuhai?: boolean[]
}

const sh = (ctx: OffenseCtx, counts: number[]): number =>
  ctx.fakeOpen || ctx.ordinary || ctx.melds.length > 0 ? shantenStandard(counts, ctx.melds.length) : shanten(counts, 0)

/**
 * Chance of still being in the hand after the go-around that leaves `t` draws:
 * no opponent wins, and a hand that is not tenpai is not scared off by a new threat.
 */
function survive(ctx: OffenseCtx, t: number, s: number): number {
  const i = ctx.draws - t
  const sigma = ctx.sigma[i] ?? 1
  if (s <= 0) return sigma
  return sigma * (1 - (ctx.threat[i] ?? 0) * Math.min(1, FOLD_WHEN_THREATENED[Math.min(2, s)] * TUNING.foldWeight))
}

/**
 * What one more discard costs a hand that is not tenpai. It can usually pick
 * the safer of its tiles, and it only keeps going against a new threat as
 * often as it does not fold.
 */
function stayCost(ctx: OffenseCtx, t: number, s: number): number {
  const i = ctx.draws - t
  const total = ctx.pushCost[i] ?? 0
  const fresh = Math.max(0, total - ctx.baseCost)
  return 0.6 * (ctx.baseCost + fresh * (1 - FOLD_WHEN_THREATENED[Math.min(2, s)]))
}

/** Chance that the discard behind stayCost does not deal in. */
function stayLive(ctx: OffenseCtx, t: number, s: number): number {
  if (!TUNING.dealEnds) return 1
  const i = ctx.draws - t
  const fresh = Math.max(0, (ctx.pushProb[i] ?? 0) - ctx.baseProb)
  return 1 - 0.6 * (ctx.baseProb + fresh * (1 - FOLD_WHEN_THREATENED[Math.min(2, s)]))
}

const effLive = (ctx: OffenseCtx, counts: number[], k: Kind): number =>
  ctx.live[k] - Math.max(0, counts[k] - ctx.root[k])

/** How readily opponents throw a tile I am waiting on, relative to an average tile. */
function ronBias(ctx: OffenseCtx, k: Kind): number {
  if (isHonor(k)) return RON_TILE_BIAS.honor
  const n = k % 9
  let bias = n === 0 || n === 8 ? RON_TILE_BIAS.terminal : n === 1 || n === 7 ? RON_TILE_BIAS.edge : n === 2 || n === 6 ? RON_TILE_BIAS.inner : RON_TILE_BIAS.middle
  // 筋引っ掛け suji hikkake: my own discards make this tile look safe.
  const low = n >= 3 // a ryanmen could wait on this tile and the one three below
  const high = n <= 5
  const lowGone = !low || ctx.myDiscards.has(k - 3)
  const highGone = !high || ctx.myDiscards.has(k + 3)
  const shown = (low && ctx.myDiscards.has(k - 3)) || (high && ctx.myDiscards.has(k + 3))
  if (lowGone && highGone && shown) bias = Math.max(bias, RON_TILE_BIAS.sujiTrap)
  return bias
}

/** Riichi-only han: what a hand loses by staying silent. */
const RIICHI_YAKU = new Set<YakuId>(['riichi', 'double-riichi', 'ippatsu'])

/**
 * What a riichi-mode win would be worth undeclared: the same hand one han
 * lower, or nothing if riichi was its only yaku.
 */
function silentWorth(ctx: OffenseCtx, result: WinResult, tsumo: boolean): number {
  if (!result.yaku.some((y) => !RIICHI_YAKU.has(y.id))) return 0
  const lost = result.yaku.filter((y) => RIICHI_YAKU.has(y.id)).reduce((n, y) => n + y.han, 0)
  const base = result.yakuman ? result.base : basePoints(result.han - lost, result.fu, 0)
  const pay = payment(base, ctx.isDealer, tsumo, ctx.honba)
  return ctx.stakes.active ? ctx.stakes.win(pay, tsumo, ctx.pot) : pay.total + ctx.pot
}

function scoreWin(ctx: OffenseCtx, counts: number[], k: Kind, tsumo: boolean): { points: number; result: WinResult | null } {
  let dora = ctx.meldDora
  for (let j = 0; j < 34; j++) if (counts[j] && ctx.doraValue[j]) dora += counts[j] * ctx.doraValue[j]
  const input = {
    hand: counts,
    melds: ctx.melds,
    winKind: k,
    tsumo,
    riichi: (ctx.mode === 'riichi' ? 1 : 0) as 0 | 1,
    bakaze: ctx.bakaze,
    jikaze: ctx.jikaze,
    dora,
    aka: ctx.aka,
  }
  let result: WinResult | null = null
  if (!ctx.fakeOpen) {
    result = evaluateWin(input)
  } else {
    // Planning to call: score the hand with one of its sets shown.
    for (const d of decompose(counts)) {
      if (d.sets.length + ctx.melds.length !== 4) continue
      const tried = new Set<string>()
      for (const s of d.sets) {
        const key = `${s.type}${s.kind}`
        if (tried.has(key)) continue
        tried.add(key)
        const c = counts.slice()
        let meld: Meld
        if (s.type === 'koutsu') {
          c[s.kind] -= 3
          meld = { type: 'pon', tiles: [s.kind * 4 + 1, s.kind * 4 + 2, s.kind * 4 + 3], called: null, from: null }
        } else {
          c[s.kind]--
          c[s.kind + 1]--
          c[s.kind + 2]--
          meld = {
            type: 'chii',
            tiles: [s.kind * 4 + 1, (s.kind + 1) * 4 + 1, (s.kind + 2) * 4 + 1],
            called: null,
            from: null,
          }
        }
        if (c[k] < 1) continue // the winning tile must stay in the concealed part
        const r = evaluateWin({ ...input, hand: c, melds: [...ctx.melds, meld] })
        if (r && (!result || r.base > result.base)) result = r
      }
    }
  }
  if (!result) return { points: 0, result: null }
  const bonus = ctx.mode === 'riichi' && result.yakuman === 0
  if (ctx.stakes.active) {
    // Near the end of a hanchan a win is worth what it does to the placement,
    // so the plain win and the one with the extra han are valued separately.
    const worth = (b: number): number => ctx.stakes.win(payment(b, ctx.isDealer, tsumo, ctx.honba), tsumo, ctx.pot)
    const plain = worth(result.base)
    return { points: bonus ? (1 - RIICHI_BONUS_HAN) * plain + RIICHI_BONUS_HAN * worth(basePoints(result.han + 1, result.fu, 0)) : plain, result }
  }
  let base = result.base
  if (bonus) {
    // 裏ドラ uradora and 一発 ippatsu: sometimes one more han.
    base = (1 - RIICHI_BONUS_HAN) * base + RIICHI_BONUS_HAN * basePoints(result.han + 1, result.fu, 0)
  }
  return { points: payment(base, ctx.isDealer, tsumo, ctx.honba).total + ctx.pot, result }
}

function emptyNode(s: number, draws: number): Node {
  return {
    shanten: s,
    ukeire: 0,
    accept: [],
    f: new Float64Array(draws + 1),
    h: new Float64Array(draws + 1),
    tp: new Float64Array(draws + 1),
    st: new Float64Array(draws + 1),
    rk: new Float64Array(draws + 1),
    waits: [],
    furiten: false,
    yaku: new Map(),
    han: 0,
    dora: 0,
    kokushiPts: 0,
    nextUkeire: 0,
    goodShape: 0,
    q: 0,
    ponKinds: [],
  }
}

function leaf(ctx: OffenseCtx, counts: number[]): Node {
  const T = ctx.draws
  const node = emptyNode(0, T)
  const n = ctx.unseen
  let pTsumo = 0
  let pRon = 0
  let pv = 0
  let pvTsumo = 0
  let liveTotal = 0
  // The same hand undeclared (riichi mode only).
  let pSilent = 0
  let pvSilent = 0
  const silent = ctx.mode === 'riichi' && TUNING.damaLeaf > 0
  const kappa = 3 * RON_FACTOR[ctx.mode]
  const waitKinds: Kind[] = []
  for (let k = 0; k < 34; k++) {
    if (counts[k] >= 4) continue
    counts[k]++
    if (sh(ctx, counts) === -1) waitKinds.push(k)
    counts[k]--
  }
  node.furiten = waitKinds.some((k) => ctx.myDiscards.has(k))
  let yakuWeight = 0
  for (const k of waitKinds) {
    const liveK = Math.max(0, effLive(ctx, counts, k))
    counts[k]++
    const ron = scoreWin(ctx, counts, k, false)
    const tsumo = scoreWin(ctx, counts, k, true)
    counts[k]--
    const ronPoints = node.furiten ? 0 : ron.points
    node.waits.push({ kind: k, live: liveK, ron: ronPoints, tsumo: tsumo.points, result: ron.result ?? tsumo.result })
    if (liveK === 0) continue
    liveTotal += liveK
    const rate = liveK / n
    if (tsumo.points > 0) {
      pTsumo += rate
      pv += rate * tsumo.points
      pvTsumo += rate * tsumo.points
    }
    if (ronPoints > 0) {
      const r = rate * kappa * ronBias(ctx, k)
      pRon += r
      pv += r * ronPoints
    }
    if (silent) {
      const quietTsumo = tsumo.result ? silentWorth(ctx, tsumo.result, true) : 0
      const quietRon = !node.furiten && ron.result ? silentWorth(ctx, ron.result, false) : 0
      if (quietTsumo > 0) {
        pSilent += rate
        pvSilent += rate * quietTsumo
      }
      if (quietRon > 0) {
        const r = rate * 3 * RON_FACTOR.dama * ronBias(ctx, k)
        pSilent += r
        pvSilent += r * quietRon
      }
    }
    const shown = ron.result ?? tsumo.result
    if (shown) {
      yakuWeight += liveK
      for (const y of shown.yaku) node.yaku.set(y.id, (node.yaku.get(y.id) ?? 0) + liveK)
      node.han += liveK * shown.han
      node.dora += liveK * (shown.dora + shown.aka)
    }
  }
  for (const [id, w] of node.yaku) node.yaku.set(id, w / yakuWeight)
  if (yakuWeight > 0) {
    node.han /= yakuWeight
    node.dora /= yakuWeight
  }
  // Thirteen orphans is never also an ordinary hand: a tenpai is all kokushi or none.
  node.kokushiPts = (node.yaku.get('kokushi') ?? 0) > 0.5 ? 1 : 0
  node.ukeire = liveTotal
  node.accept = waitKinds
  const p = Math.min(0.9, pTsumo + pRon)
  node.q = p
  node.tp[0] = 1
  // Two ways to sit on a tenpai. A: push every tile whatever happens (for a
  // closed hand, by declaring riichi). B: stay quiet, push only against the
  // players who are threats already, and give up as soon as someone new
  // attacks. At each point the hand takes whichever is worth more, or folds at
  // once if neither is worth anything.
  const riichi = ctx.mode === 'riichi'
  const a = { f: 0, h: 0, tp: 1, rk: 0 }
  const b = { f: 0, h: 0, tp: 1, rk: 0 }
  // B's chance to win and its winnings. For a riichi hand, B is "do not declare":
  // the hand one han lower, with ron only if it has another yaku (or, without
  // the damaLeaf switch, tsumo only at about half the value).
  const pB = silent ? Math.min(0.9, pSilent) : riichi ? Math.min(0.9, pTsumo) : p
  const pvB = silent ? pvSilent : riichi ? pvTsumo * 0.5 : pv
  for (let t = 1; t <= T; t++) {
    const i = T - t
    const sigma = ctx.sigma[i] ?? 1
    const sigmaA = riichi ? (ctx.riichiSigma[i] ?? 1) : sigma
    const costA = riichi ? (ctx.riichiPushCost[i] ?? 0) : (ctx.pushCost[i] ?? 0)
    // After failing to win, the tile thrown may deal in, and that ends the hand.
    const liveA = TUNING.dealEnds ? 1 - (riichi ? (ctx.riichiPushProb[i] ?? 0) : (ctx.pushProb[i] ?? 0)) : 1
    const liveB = TUNING.dealEnds ? 1 - ctx.baseProb : 1
    const stepA = {
      f: sigmaA * (p + (1 - p) * liveA * a.f),
      h: sigmaA * (pv + (1 - p) * liveA * a.h),
      tp: sigmaA * (1 - p) * liveA * a.tp,
      rk: sigmaA * (1 - p) * (costA + liveA * a.rk),
    }
    const calm = sigma * (1 - (ctx.threat[i] ?? 0))
    const stepB = {
      f: calm * (pB + (1 - pB) * liveB * b.f),
      h: calm * (pvB + (1 - pB) * liveB * b.h),
      tp: calm * (1 - pB) * liveB * b.tp,
      rk: calm * (1 - pB) * (ctx.baseCost + liveB * b.rk),
    }
    Object.assign(a, stepA)
    Object.assign(b, stepB)
    // A riichi costs 1,000 that only a win brings back.
    const stick = riichi ? ctx.stick * (1 - a.f) : 0
    const netA = a.h + a.tp * ctx.tenpaiValue - a.rk - stick
    // Once riichi is declared with this discard there is no B.
    const netB = ctx.committed ? -Infinity : b.h + b.tp * ctx.tenpaiValue - b.rk
    const pick = netA >= netB ? a : b
    if (!ctx.committed && Math.max(netA, netB) < 0) continue // not worth sitting on: fold
    node.f[t] = pick.f
    node.h[t] = pick.h
    node.tp[t] = pick.tp
    node.rk[t] = pick.rk
    node.st[t] = pick === a ? stick : 0
  }
  return node
}

function callFactor(k: Kind): number {
  if (isHonor(k)) return CALL_FACTOR.honor
  const n = k % 9
  return n === 0 || n === 8 ? CALL_FACTOR.terminal : n === 1 || n === 7 ? CALL_FACTOR.edge : CALL_FACTOR.middle
}

/** Can tile `k`, just added to `counts`, be taken from a discard instead of drawn? */
function callBoost(ctx: OffenseCtx, counts: number[], k: Kind): number {
  if (ctx.mode !== 'open') return 1
  const f = callFactor(k)
  if (counts[k] >= 3) return 1 + 3 * f
  if (k < 27) {
    const n = k % 9
    const has = (d: number): boolean => n + d >= 0 && n + d <= 8 && counts[k + d] > 0
    if ((has(-2) && has(-1)) || (has(-1) && has(1)) || (has(1) && has(2))) return 1 + f
  }
  return 1
}

/** Live tiles that lower shanten, without building the subtree. */
export function quickUkeire(ctx: OffenseCtx, counts: number[], s: number): { total: number; kinds: Kind[] } {
  let total = 0
  const kinds: Kind[] = []
  for (let k = 0; k < 34; k++) {
    if (counts[k] >= 4) continue
    const n = effLive(ctx, counts, k)
    if (n <= 0) continue
    counts[k]++
    if (sh(ctx, counts) < s) {
      total += n
      kinds.push(k)
    }
    counts[k]--
  }
  return { total, kinds }
}

/** After drawing into 14 tiles: the discard that keeps `target` shanten and plays best. */
function bestAfterDraw(ctx: OffenseCtx, counts: number[], target: number, depth: number): Node | null {
  const options: Kind[] = []
  for (let x = 0; x < 34; x++) {
    if (counts[x] === 0) continue
    counts[x]--
    if (sh(ctx, counts) === target) options.push(x)
    counts[x]++
  }
  if (options.length === 0) return null
  const left = Math.max(1, ctx.draws - depth)
  let best: Node | null = null
  if (target === 0) {
    for (const x of options) {
      counts[x]--
      const node = evalNode(ctx, counts, depth)
      counts[x]++
      const v = net(ctx, node, left)
      const w = best ? net(ctx, best, left) : -Infinity
      if (!best || v > w || (v === w && node.ukeire > best.ukeire)) best = node
    }
    return best
  }
  let pick = options[0]
  let pickScore = -Infinity
  const closed = !ctx.fakeOpen && ctx.melds.length === 0
  for (const x of options) {
    counts[x]--
    // Ukeire, counting draws that only help 七対子 chiitoitsu at less than face
    // value: they are wide but each one is used up as soon as it pairs.
    let u = 0
    for (let k = 0; k < 34; k++) {
      if (counts[k] >= 4) continue
      const n = effLive(ctx, counts, k)
      if (n <= 0) continue
      counts[k]++
      if (sh(ctx, counts) < target) u += closed && shantenStandard(counts, 0) >= target ? n * 0.45 : n
      counts[k]--
    }
    counts[x]++
    // Among equal ukeire, throw what is worth least: not dora, and terminals / honors first.
    const score = u * 10 - ctx.doraValue[x] * 4 + (isYaochuu(x) ? 1.5 : 0) + (isHonor(x) ? 0.5 : 0)
    if (score > pickScore) {
      pickScore = score
      pick = x
    }
  }
  counts[pick]--
  best = evalNode(ctx, counts, depth)
  counts[pick]++
  return best
}

export function evalNode(ctx: OffenseCtx, counts: number[], depth: number): Node {
  const key = counts.join('')
  const cached = ctx.cache.get(key)
  if (cached) return cached
  const s = sh(ctx, counts)
  let node: Node
  if (s <= 0) {
    node = leaf(ctx, counts)
    ctx.cache.set(key, node)
    return node
  }
  const T = ctx.draws
  node = emptyNode(s, T)
  const accepts: { k: Kind; n: number }[] = []
  for (let k = 0; k < 34; k++) {
    if (counts[k] >= 4) continue
    const n = effLive(ctx, counts, k)
    if (n <= 0) continue
    counts[k]++
    if (sh(ctx, counts) < s) accepts.push({ k, n })
    counts[k]--
  }
  node.accept = accepts.map((a) => a.k)
  node.ukeire = accepts.reduce((sum, a) => sum + a.n, 0)
  if (accepts.length === 0) {
    ctx.cache.set(key, node)
    return node
  }
  // Beam: when there are more draws than we can afford to follow, follow an
  // evenly spaced sample of them (ordered by how many copies are live), each
  // standing in for its neighbours. Taking only the most plentiful draws would
  // flatter the hand.
  const width = ctx.beam[depth] ?? 1
  let followed: { k: Kind; n: number; weight: number }[]
  if (accepts.length > width) {
    const sorted = [...accepts].sort((a, b) => b.n - a.n || a.k - b.k)
    followed = []
    for (let i = 0; i < width; i++) {
      const from = Math.floor((i * sorted.length) / width)
      const to = Math.floor(((i + 1) * sorted.length) / width)
      let weight = 0
      for (let j = from; j < to; j++) weight += sorted[j].n
      const rep = sorted[Math.floor((from + to - 1) / 2)]
      followed.push({ k: rep.k, n: rep.n, weight })
    }
  } else {
    followed = accepts.map((a) => ({ ...a, weight: a.n }))
  }
  const kids: { q: number; n: number; child: Node }[] = []
  let qTotal = 0
  for (const a of followed) {
    counts[a.k]++
    const child = bestAfterDraw(ctx, counts, s - 1, depth + 1)
    const boost = callBoost(ctx, counts, a.k)
    counts[a.k]--
    if (!child) continue
    const q = (a.weight / ctx.unseen) * boost
    kids.push({ q, n: a.weight, child })
    qTotal += q
  }
  const left = Math.max(1, T - depth - 1)
  const fill = (): void => {
    if (qTotal > 0.92) {
      const shrink = 0.92 / qTotal
      for (const kid of kids) kid.q *= shrink
      qTotal = 0.92
    }
    for (let t = 1; t <= T; t++) {
      const sg = survive(ctx, t, s)
      let f = (1 - qTotal) * node.f[t - 1]
      let h = (1 - qTotal) * node.h[t - 1]
      let tp = (1 - qTotal) * node.tp[t - 1]
      let st = (1 - qTotal) * node.st[t - 1]
      let rk = (1 - qTotal) * node.rk[t - 1]
      for (const kid of kids) {
        f += kid.q * kid.child.f[t - 1]
        h += kid.q * kid.child.h[t - 1]
        tp += kid.q * kid.child.tp[t - 1]
        st += kid.q * kid.child.st[t - 1]
        rk += kid.q * kid.child.rk[t - 1]
      }
      // Staying in the hand means throwing a tile this turn too: it costs
      // points, and if it deals in there is no continuation.
      const live = stayLive(ctx, t, s)
      f *= live
      h *= live
      tp *= live
      st *= live
      rk = stayCost(ctx, t, s) + live * rk
      if (!ctx.committed && sg * (h + tp * ctx.tenpaiValue - rk - st) < 0) {
        // Not worth carrying on from here: fold.
        node.f[t] = node.h[t] = node.tp[t] = node.st[t] = node.rk[t] = 0
        continue
      }
      node.f[t] = sg * f
      node.h[t] = sg * h
      node.tp[t] = sg * tp
      node.st[t] = sg * st
      node.rk[t] = sg * rk
    }
  }
  fill()
  // A closed hand may still pon a yakuhai pair, if that is worth more than waiting.
  if (ctx.pon && ctx.yakuhai) {
    for (const a of accepts) {
      if (counts[a.k] !== 2 || !ctx.yakuhai[a.k]) continue
      counts[a.k]++
      const target = shantenStandard(counts, ctx.melds.length)
      const child = bestAfterDraw(ctx.pon, counts, target, depth + 1)
      counts[a.k]--
      if (!child || net(ctx.pon, child, left) <= net(ctx, node, left)) continue
      const q = (a.n / ctx.unseen) * 3 * callFactor(a.k)
      kids.push({ q, n: 0, child })
      qTotal += q
      node.ponKinds.push(a.k)
    }
    if (TUNING.yakuhaiPon) {
      // The third tile of a yakuhai pair may not bring the hand a step closer
      // (five blocks and this pair as the head), yet taking it gives the hand
      // its yaku and lets every other set be called. The tree follows only
      // draws that lower shanten, so without this it never saw that hand, and
      // a pair of 東 was worth less to the dealer than a pair of 西.
      const before = net(ctx, node, left)
      for (let k = 27; k < 34; k++) {
        if (counts[k] !== 2 || !ctx.yakuhai[k] || accepts.some((a) => a.k === k)) continue
        const n = effLive(ctx, counts, k)
        if (n <= 0) continue
        counts[k]++
        const target = shantenStandard(counts, ctx.melds.length)
        // Keep the set: throw whatever else leaves the widest hand.
        let out = -1
        let widest = -1
        for (let x = 0; x < 34; x++) {
          if (x === k || !counts[x]) continue
          counts[x]--
          if (sh(ctx.pon, counts) === target) {
            const u = quickUkeire(ctx.pon, counts, target).total
            if (u > widest) {
              widest = u
              out = x
            }
          }
          counts[x]++
        }
        let child: Node | null = null
        if (out >= 0) {
          counts[out]--
          child = evalNode(ctx.pon, counts, depth + 1)
          counts[out]++
        }
        counts[k]--
        if (!child || net(ctx.pon, child, left) <= before) continue
        // Drawn, or called from any of the three others.
        const q = (n / ctx.unseen) * (1 + 3 * callFactor(k))
        kids.push({ q, n: 0, child })
        qTotal += q
        node.ponKinds.push(k)
      }
    }
    if (node.ponKinds.length) fill()
  }
  node.q = qTotal
  // Summaries for the explanation.
  let wSum = 0
  let nSum = 0
  let hSum = 0
  for (const kid of kids) {
    const wh = kid.q * (kid.child.h[left] + 1e-9)
    hSum += wh
    node.kokushiPts += wh * kid.child.kokushiPts
    nSum += kid.n
    node.nextUkeire += kid.n * kid.child.ukeire
    if (kid.child.ukeire >= (kid.child.shanten === 0 ? 6 : 16)) node.goodShape += kid.n
    const w = kid.q * (kid.child.f[left] + 1e-9)
    wSum += w
    for (const [id, share] of kid.child.yaku) node.yaku.set(id, (node.yaku.get(id) ?? 0) + w * share)
    node.han += w * kid.child.han
    node.dora += w * kid.child.dora
  }
  if (nSum > 0) {
    node.nextUkeire /= nSum
    node.goodShape /= nSum
  }
  if (hSum > 0) node.kokushiPts /= hSum
  if (wSum > 0) {
    for (const [id, v] of node.yaku) node.yaku.set(id, v / wSum)
    node.han /= wSum
    node.dora /= wSum
  }
  ctx.cache.set(key, node)
  return node
}

/** What a hand is worth with `t` draws left: winnings and tenpai payments less deal-ins and sticks. */
export function net(ctx: OffenseCtx, node: Node, t: number): number {
  return node.h[t] + node.tp[t] * ctx.tenpaiValue - node.rk[t] - node.st[t]
}

export interface Tegawari {
  f: Float64Array
  h: Float64Array
  tp: Float64Array
  st: Float64Array
  rk: Float64Array
  /** Live tiles that improve the hand without lowering shanten. */
  tiles: number
  kinds: Kind[]
}

/**
 * 手変わり tegawari at the root: draws that do not lower shanten but, after
 * swapping a tile out, leave a hand worth more. Returns the root's curves with
 * those draws added as extra branches.
 */
export function withTegawari(ctx: OffenseCtx, counts: number[], node: Node, alt: OffenseCtx = ctx): Tegawari {
  const T = ctx.draws
  const s = node.shanten
  const accepted = new Set(node.accept)
  const near = new Array<boolean>(34).fill(false)
  for (let k = 0; k < 34; k++) {
    if (!counts[k]) continue
    near[k] = true
    if (k < 27) {
      const n = k % 9
      for (let d = -2; d <= 2; d++) if (n + d >= 0 && n + d <= 8) near[k + d] = true
    }
  }
  const horizon = Math.max(1, T - 1)
  const alts: { q: number; child: Node }[] = []
  const kinds: Kind[] = []
  let tiles = 0
  let qAlt = 0
  for (let b = 0; b < 34; b++) {
    if (!near[b] || accepted.has(b) || counts[b] >= 4) continue
    const n = effLive(ctx, counts, b)
    if (n <= 0) continue
    counts[b]++
    const swaps: { x: Kind; u: number }[] = []
    for (let x = 0; x < 34; x++) {
      if (x === b || !counts[x]) continue
      counts[x]--
      if (sh(ctx, counts) === s) swaps.push({ x, u: quickUkeire(ctx, counts, s).total })
      counts[x]++
    }
    swaps.sort((p, q) => q.u - p.u)
    let best: Node | null = null
    const sw = swaps[0]
    // A swap that does not widen the hand is only worth a look if it adds a dora.
    if (sw && (sw.u > node.ukeire || ctx.doraValue[b] > 0)) {
      counts[sw.x]--
      best = evalNode(alt, counts, 0)
      counts[sw.x]++
    }
    counts[b]--
    if (best && net(ctx, best, horizon) > net(ctx, node, horizon) * 1.03 + 1) {
      const q = n / ctx.unseen
      alts.push({ q, child: best })
      qAlt += q
      tiles += n
      kinds.push(b)
    }
  }
  const out: Tegawari = {
    f: new Float64Array(T + 1),
    h: new Float64Array(T + 1),
    tp: new Float64Array(T + 1),
    st: new Float64Array(T + 1),
    rk: new Float64Array(T + 1),
    tiles,
    kinds,
  }
  if (alts.length === 0 || (node.shanten === 0 && ctx.mode === 'riichi')) {
    out.f.set(node.f)
    out.h.set(node.h)
    out.tp.set(node.tp)
    out.st.set(node.st)
    out.rk.set(node.rk)
    out.tiles = 0
    out.kinds = []
    return out
  }
  const stay = Math.max(0, 1 - node.q - qAlt)
  out.tp[0] = node.tp[0]
  for (let t = 1; t <= T; t++) {
    const sg = survive(ctx, t, s)
    // The node's curves are sg * live * (branches + stay) for a hand that is
    // not tenpai, with this turn's discard cost added to the deal-ins. Undo
    // that to recover what the ordinary branches contribute.
    const live = s > 0 ? stayLive(ctx, t, s) : 1
    const cost = s > 0 ? stayCost(ctx, t, s) : 0
    const k = sg * live
    let f = node.f[t] / k - (1 - node.q) * node.f[t - 1] + stay * out.f[t - 1]
    let h = node.h[t] / k - (1 - node.q) * node.h[t - 1] + stay * out.h[t - 1]
    let tp = node.tp[t] / k - (1 - node.q) * node.tp[t - 1] + stay * out.tp[t - 1]
    let st = node.st[t] / k - (1 - node.q) * node.st[t - 1] + stay * out.st[t - 1]
    // A node that folded at this point has no deal-ins to recover.
    const folded = node.f[t] === 0 && node.rk[t] === 0
    let rk = (folded ? 0 : (node.rk[t] / sg - cost) / live) - (1 - node.q) * node.rk[t - 1] + stay * out.rk[t - 1]
    for (const a of alts) {
      f += a.q * a.child.f[t - 1]
      h += a.q * a.child.h[t - 1]
      tp += a.q * a.child.tp[t - 1]
      st += a.q * a.child.st[t - 1]
      rk += a.q * a.child.rk[t - 1]
    }
    out.f[t] = k * Math.max(0, f)
    out.h[t] = k * Math.max(0, h)
    out.tp[t] = k * Math.max(0, tp)
    out.st[t] = k * Math.max(0, st)
    out.rk[t] = sg * (cost + live * Math.max(0, rk))
  }
  return out
}

/** Beam widths by how far the hand is from tenpai. */
export function beamFor(shantenAfterDiscard: number, narrow = false): number[] {
  if (narrow) return [12, 3, 2, 1, 1, 1, 1, 1]
  if (shantenAfterDiscard <= 2) return [99, 99, 99]
  if (shantenAfterDiscard === 3) return [99, 8, 4, 99]
  if (shantenAfterDiscard === 4) return [99, 6, 3, 2, 99]
  return [99, 4, 2, 2, 1, 1, 1, 1]
}
