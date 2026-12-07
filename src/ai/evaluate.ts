/**
 * The evaluator. For every legal action it builds one number, the expected
 * points gained (EV), out of named parts:
 *
 *   EV = - deal-in now                      (danger.ts: who is tenpai x which waits hit this tile)
 *        + (1 - deal-in now) x best of
 *            push:  points I win            (offense.ts: win probability x hand value)
 *                   + tenpai at the draw
 *                   - deal-ins while I keep pushing
 *                   - the riichi stick if I do not win
 *            fold:  - deal-ins once I run out of safe tiles
 *        + flexibility                       (draws that improve the shape without lowering shanten)
 *        - safety reserve                    (what I am left holding if someone attacks next)
 *
 * Because the parts are kept, the difference between two actions can be
 * explained part by part (explain.ts).
 */

import type { CallAction, CallOptions, Observation, TurnAction, TurnOptions } from '../engine/game'
import { shanten, shantenStandard } from '../engine/shanten'
import { type Kind, type TileId, isAka, isDragon, isYaochuu, kindOf, suitOf } from '../engine/tiles'
import type { Meld } from '../engine/yaku'
import { type Safety, type Threat, assessThreats, classify } from './danger'
import { type Mode, type Node, type OffenseCtx, beamFor, evalNode, withTegawari } from './offense'
import {
  GRADES,
  type GradeId,
  KAN_DORA,
  OPP_TSUMO_SHARE,
  OPP_WIN_HAZARD,
  RIICHI_BY_TURN,
  RIICHI_INTIMIDATION,
  RIICHI_SLOWS_OTHERS,
  STEP_BACK_DISCOUNT,
  FAR_HAND_WIN,
  TENPAI_AT_DRAW_VALUE,
  TENPAI_BY_MELDS,
  TENPAI_BY_TURN,
  TUNING,
  threatSoon,
} from './params'
import { type View, makeView } from './view'

export interface RiskLine {
  seat: number
  /** Probability of dealing in to this player with this tile. */
  prob: number
  /** Points paid if it happens. */
  cost: number
  tenpai: number
  hit: number
  safety: Safety
}

export interface Candidate {
  tile: TileId
  kind: Kind
  aka: boolean
  riichi: boolean
  /** How the hand is meant to be finished. */
  mode: Mode
  /** Closed now but best played by calling. */
  wantsToCall: boolean
  plan: 'push' | 'fold'
  shanten: number
  ukeire: number
  accept: Kind[]
  node: Node
  winProb: number
  /** Average points when the hand wins. */
  winPoints: number
  /** Expected points won (winProb x winPoints, discounted for being beaten to it). */
  attack: number
  tenpaiAtDraw: number
  risks: RiskLine[]
  dealIn: number
  dealInCost: number
  futureRisk: number
  stick: number
  flex: number
  /** Live tiles that improve the shape without lowering shanten. */
  flexTiles: number
  /** The full analysis was run for this discard: only then are flex and flexTiles known. */
  refined: boolean
  /** How many shanten this discard gives up (see BuildArgs.stepsBack). */
  stepsBack: number
  reserve: number
  /** Kind left in hand as the next tile to go, and how dangerous it would be. */
  reserveTile: Kind | null
  pushValue: number
  foldValue: number
  ev: number
  loss: number
  grade: GradeId
}

/** Declaring a カン kan, weighed against not declaring it. */
export interface KanChoice {
  /** 暗槓 ankan, 加槓 kakan, or 大明槓 daiminkan ('minkan'). */
  type: 'ankan' | 'kakan' | 'minkan'
  kind: Kind
  /** The hand as it stands after the kan, before the replacement draw. */
  stay: Candidate
  /** Shanten without the kan (after the best discard, or as the hand stands for a call) and with it. */
  shantenBefore: number
  shantenAfter: number
  /** Points the new dora indicator adds to my own expected winnings. */
  doraGain: number
  /** Points it adds to what the opponents' hands cost me (deal-ins and their tsumo). */
  doraCost: number
  /** Expected points lost to 槍槓 chankan: an added kan can be robbed. */
  chankan: number
  ev: number
  loss: number
  grade: GradeId
}

export interface TurnAnalysis {
  view: View
  threats: Threat[]
  candidates: Candidate[]
  best: Candidate
  /** Kans that may be declared this turn, best first. */
  kans: KanChoice[]
  /** A kan is worth more than the best discard. */
  kanBest: boolean
  /** Winning by tsumo is available (always right in this trainer). */
  tsumo: { points: number } | null
  /** Current shanten of the 13 tiles I would keep at best. */
  shanten: number
  ms: number
}

interface OpponentCurve {
  /** sigma[i]: chance that no opponent wins during go-around i. */
  sigma: number[]
  /** tsumoCost[i]: points I expect to lose in go-around i to an opponent's tsumo. */
  tsumoCost: number[]
  /** threat[i]: chance that an opponent newly becomes a threat during go-around i. */
  threat: number[]
  /** pushCost[i]: expected points lost by throwing one unchosen tile in go-around i. */
  pushCost: number[]
  /** The part of pushCost due to players who are threats already. */
  baseCost: number
  /** The chances that go with pushCost and baseCost: that the tile deals in at all. */
  pushProb: number[]
  baseProb: number
  /** At an exhaustive draw: what I expect to receive if tenpai, and to pay if not. */
  drawReceive: number
  drawPay: number
  /** Chance that no opponent wins before the wall runs out. */
  reachDraw: number
}

const curveCache = new WeakMap<Threat[], Map<string, OpponentCurve>>()

/** How the opponents' chances of winning develop over the rest of the hand. */
function opponentCurve(view: View, threats: Threat[], draws: number, iRiichi: boolean): OpponentCurve {
  let byKey = curveCache.get(threats)
  if (!byKey) {
    byKey = new Map()
    curveCache.set(threats, byKey)
  }
  // The knobs that change a curve are part of its key, so experiments that
  // switch them between runs never read a stale one.
  const key = `${draws}:${iRiichi ? 1 : 0}:${TUNING.honba}:${TUNING.riskWeight}`
  const hit = byKey.get(key)
  if (hit) return hit
  const sigma: number[] = []
  const tsumoCost: number[] = []
  const threat: number[] = []
  /** Chance this opponent is tenpai `i` go-arounds from now. */
  const slow = iRiichi ? RIICHI_SLOWS_OTHERS : 1
  const tenpaiAt = (t: Threat, i: number): number => {
    const turn = Math.min(19, view.obs.discards[t.seat].length + i)
    if (t.kind === 'riichi') return 1
    if (t.kind === 'open') {
      const melds = Math.min(3, view.obs.melds[t.seat].filter((m) => m.type !== 'ankan').length)
      return t.tenpai + slow * Math.max(0, TENPAI_BY_MELDS[melds][Math.min(17, turn)] - t.tenpai)
    }
    const now = TENPAI_BY_TURN[Math.min(19, view.obs.discards[t.seat].length)]
    return Math.min(1, t.tenpai + (slow * (TENPAI_BY_TURN[turn] - now)) / Math.max(0.2, 1 - now))
  }
  // How dangerous a tile drawn at random is to each opponent, if they are tenpai.
  const honba = TUNING.honba ? view.obs.honba : 0
  /** Chance that a tile drawn at random deals in to each opponent, if they are tenpai. */
  const blindHit = threats.map((t) => {
    let hit = 0
    for (let k = 0; k < 34; k++) hit += (view.live[k] / view.unseen) * t.hit[k]
    return hit
  })
  const blind = threats.map((t, n) => {
    let hit = 0
    for (let k = 0; k < 34; k++) hit += (view.live[k] / view.unseen) * t.hit[k] * (1 + 0.45 * view.doraValue[k])
    const plain = hit * t.value * TUNING.riskWeight + blindHit[n] * 300 * honba
    // In placement terms: the average amount, valued as a deal-in to this seat.
    return view.stakes.active && blindHit[n] > 0 ? blindHit[n] * view.stakes.lose(t.seat, plain / blindHit[n]) : plain
  })
  const pushCost: number[] = []
  const pushProb: number[] = []
  const baseCost = threats.reduce((sum, t, n) => sum + (t.kind === 'quiet' ? 0 : t.tenpai * blind[n]), 0)
  const baseProb = threats.reduce((sum, t, n) => sum + (t.kind === 'quiet' ? 0 : t.tenpai * blindHit[n]), 0)
  for (let i = 0; i < Math.max(1, draws); i++) {
    let s = 1
    let cost = 0
    let calm = 1
    let push = 0
    let safe = 1
    threats.forEach((t, n) => {
      push += tenpaiAt(t, i) * blind[n]
      safe *= 1 - tenpaiAt(t, i) * blindHit[n]
    })
    pushCost.push(push)
    pushProb.push(1 - safe)
    for (const t of threats) {
      const tenpai = tenpaiAt(t, i)
      let hazard = t.kind === 'riichi' ? OPP_WIN_HAZARD.riichi : t.kind === 'open' ? OPP_WIN_HAZARD.open : OPP_WIN_HAZARD.quiet
      if (iRiichi && t.kind !== 'riichi') hazard *= RIICHI_INTIMIDATION
      const win = tenpai * hazard
      s *= 1 - win
      // A tsumo is paid by everyone: half by the dealer, a quarter by each other player.
      cost += win * OPP_TSUMO_SHARE * view.stakes.tsumoBy(t.seat, t.value * 1.15, honba)
      // Someone who was not a visible threat becomes one during this go-around:
      // a closed hand declares riichi, or an open hand reaches tenpai.
      if (t.kind === 'quiet') {
        const turn = Math.min(18, view.obs.discards[t.seat].length + i)
        calm *= 1 - (RIICHI_BY_TURN[turn + 1] - RIICHI_BY_TURN[turn]) / (1 - RIICHI_BY_TURN[turn])
      } else if (t.kind === 'open') {
        calm *= 1 - Math.max(0, tenpaiAt(t, i + 1) - tenpai) / Math.max(0.05, 1 - tenpai)
      }
    }
    sigma.push(s)
    tsumoCost.push(cost)
    threat.push(1 - calm)
  }
  // 流局 ryuukyoku: the noten players pay 3,000 between them to the tenpai
  // players. Count how many of the others are tenpai by then.
  let others = [1, 0, 0, 0]
  for (const t of threats) {
    const p = tenpaiAt(t, Math.max(1, draws))
    const next = [0, 0, 0, 0]
    for (let m = 0; m < 3; m++) {
      next[m] += others[m] * (1 - p)
      next[m + 1] += others[m] * p
    }
    others = next
  }
  const drawReceive = others[0] * 3000 + others[1] * 1500 + others[2] * 1000
  const drawPay = others[1] * 1000 + others[2] * 1500 + others[3] * 3000
  const reachDraw = sigma.slice(0, draws).reduce((a, b) => a * b, 1)
  const curve = { sigma, tsumoCost, threat, pushCost, baseCost, pushProb, baseProb, drawReceive, drawPay, reachDraw }
  byKey.set(key, curve)
  return curve
}

interface PlanEval {
  node: Node
  ctx: OffenseCtx
  mode: Mode
  wantsToCall: boolean
  score: number
  /** The other ways this hand could be played (closed, as an ordinary hand only, by calling). */
  others?: PlanEval[]
}

interface EvalSetup {
  view: View
  threats: Threat[]
  /** The 14 (or 11, 8, ...) tiles the 13 are cut from. */
  root: number[]
  melds: Meld[]
  draws: number
  caches: Map<string, Map<string, Node>>
  /** Kinds that are 役牌 yakuhai for me. */
  yakuhai: boolean[]
  /** The kind being discarded by the candidate under evaluation, when it could matter for furiten. */
  gone?: Kind | null
  /** The far-hand correction to use for every hand of this setup, when it is fixed from outside. */
  lift?: number
}

function yakuhaiKinds(view: View): boolean[] {
  const y = new Array<boolean>(34).fill(false)
  y[31] = y[32] = y[33] = true
  y[view.bakaze] = true
  y[view.jikaze] = true
  return y
}

function meldDoraOf(view: View, melds: Meld[]): number {
  let n = 0
  for (const m of melds) for (const t of m.tiles) n += view.doraValue[kindOf(t)]
  return n
}

function makeCtx(
  setup: EvalSetup,
  mode: Mode,
  fakeOpen: boolean,
  aka: number,
  curve: OpponentCurve,
  beam: number[],
  cacheKey: string,
): OffenseCtx {
  const { view } = setup
  const riichiCurve = opponentCurve(view, setup.threats, setup.draws, true)
  // A hand that has just thrown one of its own waits is furiten. Hands that
  // differ in this must not share cached nodes.
  const gone = TUNING.furiten && setup.gone !== undefined && setup.gone !== null ? setup.gone : null
  if (gone !== null) cacheKey += `:f${gone}`
  let cache = setup.caches.get(cacheKey)
  if (!cache) {
    cache = new Map()
    setup.caches.set(cacheKey, cache)
  }
  return {
    root: setup.root,
    live: view.live,
    unseen: view.unseen,
    melds: setup.melds,
    mode,
    fakeOpen,
    draws: setup.draws,
    sigma: curve.sigma,
    threat: curve.threat,
    pushCost: curve.pushCost,
    baseCost: curve.baseCost,
    riichiSigma: riichiCurve.sigma,
    riichiPushCost: riichiCurve.pushCost,
    committed: false,
    tenpaiValue: (TUNING.notenPay ? curve.drawReceive + curve.drawPay : TENPAI_AT_DRAW_VALUE) * view.stakes.scale,
    stick: 1000 * view.stakes.scale,
    stakes: view.stakes,
    bakaze: view.bakaze,
    jikaze: view.jikaze,
    isDealer: view.isDealer,
    honba: view.obs.honba,
    pot: view.obs.kyoutaku * 1000,
    doraValue: view.doraValue,
    meldDora: meldDoraOf(view, setup.melds),
    aka,
    myDiscards: gone === null ? view.myDiscardKinds : new Set([...view.myDiscardKinds, gone]),
    beam,
    cache,
    pushProb: curve.pushProb,
    baseProb: curve.baseProb,
    riichiPushProb: riichiCurve.pushProb,
    yakuhai: setup.yakuhai,
  }
}

/** Could this closed hand reasonably be finished by calling? */
function openPlanViable(view: View, counts: number[]): boolean {
  let yaochuu = 0
  let pairs = 0
  const suit = [0, 0, 0, 0]
  let total = 0
  for (let k = 0; k < 34; k++) {
    const c = counts[k]
    if (!c) continue
    total += c
    suit[suitOf(k)] += c
    if (isYaochuu(k)) yaochuu += c
    if (c >= 2) pairs++
    if (c >= 2 && (isDragon(k) || k === view.bakaze || k === view.jikaze) && (c >= 3 || view.live[k] >= 1)) return true
  }
  if (yaochuu <= 1) return true // 喰いタン kuitan
  if (Math.max(suit[0], suit[1], suit[2]) + suit[3] >= total - 2) return true // 混一色 honitsu
  if (pairs >= 4) return true // 対々和 toitoi
  return false
}

function planValue(node: Node, draws: number, tenpaiValue: number): number {
  return node.h[draws] + node.tp[draws] * tenpaiValue - node.st[draws] - node.rk[draws]
}

/** Evaluate a 13-tile hand under each sensible plan and keep the best. */
function evalPlans(
  setup: EvalSetup,
  counts: number[],
  aka: number,
  opts: { riichiNow: boolean; allowRiichiLater: boolean; narrow: boolean },
): PlanEval {
  const { view, threats, melds, draws } = setup
  const open = melds.some((m) => m.type !== 'ankan')
  const sClosed = open ? shantenStandard(counts, melds.length) : shanten(counts, melds.length)
  const beam = beamFor(sClosed, opts.narrow)
  if (open) {
    const ctx = makeCtx(setup, 'open', false, aka, opponentCurve(view, threats, draws, false), beam, `open:${aka}`)
    const node = evalNode(ctx, counts, 0)
    return { node, ctx, mode: 'open', wantsToCall: false, score: planValue(node, draws, ctx.tenpaiValue) }
  }
  if (sClosed === 0 && !opts.riichiNow) {
    // Tenpai and staying silent.
    const ctx = makeCtx(setup, 'dama', false, aka, opponentCurve(view, threats, draws, false), beam, `dama:${aka}`)
    const node = evalNode(ctx, counts, 0)
    return { node, ctx, mode: 'dama', wantsToCall: false, score: planValue(node, draws, ctx.tenpaiValue) }
  }
  const closedMode: Mode = opts.allowRiichiLater || opts.riichiNow ? 'riichi' : 'dama'
  const ctx = makeCtx(setup, closedMode, false, aka, opponentCurve(view, threats, draws, opts.riichiNow), beam, `${closedMode}:${aka}:${opts.riichiNow ? 1 : 0}`)
  ctx.committed = opts.riichiNow
  const sOpen = shantenStandard(counts, 0)
  const openCtx = (): OffenseCtx => {
    const c = makeCtx(setup, 'open', true, aka, opponentCurve(view, threats, draws, false), beamFor(sOpen, opts.narrow), `fake:${aka}`)
    // A hand planned open takes its yakuhai set the same way a closed one may.
    if (TUNING.yakuhaiPon) c.pon = c
    return c
  }
  if (!opts.riichiNow && sClosed > 0) {
    // Staying closed still allows a pon of a yakuhai pair.
    ctx.pon = openCtx()
    ctx.yakuhai = setup.yakuhai
  }
  const node = evalNode(ctx, counts, 0)
  let best: PlanEval = { node, ctx, mode: closedMode, wantsToCall: false, score: planValue(node, draws, ctx.tenpaiValue) }
  if (!opts.riichiNow && sClosed > 0 && openPlanViable(view, counts)) {
    const ctxOpen = openCtx()
    const nodeOpen = evalNode(ctxOpen, counts, 0)
    const score = planValue(nodeOpen, draws, ctxOpen.tenpaiValue)
    const open: PlanEval = { node: nodeOpen, ctx: ctxOpen, mode: 'open', wantsToCall: true, score }
    if (score > best.score) best = { ...open, others: [best] }
    else best.others = [open]
  }
  if (TUNING.ordinaryPlan && !opts.riichiNow && sClosed > 0 && sOpen > sClosed) {
    // Counted as chiitoitsu or kokushi the hand is closer than as an ordinary
    // hand, and the closed tree above follows only that count. The same tiles
    // are also an ordinary hand, often a much wider one: value that too.
    const ctxStd = makeCtx(setup, closedMode, false, aka, opponentCurve(view, threats, draws, false), beamFor(sOpen, opts.narrow), `std:${closedMode}:${aka}`)
    ctxStd.ordinary = true
    ctxStd.pon = openCtx()
    ctxStd.yakuhai = setup.yakuhai
    const nodeStd = evalNode(ctxStd, counts, 0)
    best.others = [...(best.others ?? []), { node: nodeStd, ctx: ctxStd, mode: closedMode, wantsToCall: false, score: planValue(nodeStd, draws, ctxStd.tenpaiValue) }]
  }
  return best
}

/** Expected points lost by throwing `k` now, split by opponent. */
function riskOf(view: View, threats: Threat[], k: Kind, aka: boolean): { lines: RiskLine[]; prob: number; cost: number } {
  const lines: RiskLine[] = []
  let safe = 1
  let cost = 0
  // Dealing in with a dora hands them the han as well.
  const doraFactor = (1 + 0.45 * (view.doraValue[k] + (aka ? 1 : 0))) * TUNING.riskWeight
  const honba = TUNING.honba ? 300 * view.obs.honba : 0
  for (const t of threats) {
    const prob = t.risk[k]
    const c = view.stakes.lose(t.seat, t.value * doraFactor + honba)
    lines.push({ seat: t.seat, prob, cost: c, tenpai: t.tenpai, hit: t.hit[k], safety: classify(view, t, k) })
    safe *= 1 - prob
    cost += prob * c
  }
  lines.sort((a, b) => b.prob * b.cost - a.prob * a.cost)
  return { lines, prob: 1 - safe, cost }
}

/** Cost of one tile against every opponent, as if discarding it now. */
function riskCost(view: View, threats: Threat[], k: Kind): number {
  let cost = 0
  const honba = TUNING.honba ? 300 * view.obs.honba : 0
  for (const t of threats) cost += t.risk[k] * view.stakes.lose(t.seat, t.value * (1 + 0.45 * view.doraValue[k]) * TUNING.riskWeight + honba)
  return cost
}

/**
 * Points lost to opponents' tsumo while I stay in the hand: it ends sooner
 * than a folded hand does, because I may win or deal in first.
 */
function pushTsumoLoss(curve: OpponentCurve, draws: number, winProb: number, dealInLater: number): number {
  // Constant per-turn chances that add up to the hand's totals.
  const n = Math.max(1, draws)
  const win = 1 - (1 - Math.min(0.95, winProb)) ** (1 / n)
  const dealIn = 1 - (1 - Math.min(0.9, dealInLater)) ** (1 / n)
  let alive = 1
  let loss = 0
  for (let t = 0; t < draws; t++) {
    loss += alive * (curve.tsumoCost[t] ?? 0)
    alive *= (curve.sigma[t] ?? 1) * (1 - win) * (1 - dealIn)
  }
  return loss
}

/** The measured correction to a far hand's win forecast (1 when it has none). */
function farLift(setup: EvalSetup, shantenNow: number): number {
  if (setup.lift !== undefined) return setup.lift
  if (!TUNING.farHand || shantenNow < 2) return 1
  const open = setup.melds.some((m) => m.type !== 'ankan') ? 1 : 0
  const turn = setup.view.turn
  return FAR_HAND_WIN[open][Math.min(4, shantenNow) - 2][turn <= 4 ? 0 : turn <= 8 ? 1 : turn <= 12 ? 2 : 3]
}

/**
 * Apply the far-hand correction to a forecast. `keep` is what a step-back
 * discount has already left of the node's own curves.
 */
function lifted(node: Node, draws: number, lift: number, winProb: number, attack: number, keep = 1): { winProb: number; attack: number } {
  if (lift === 1) return { winProb, attack }
  // The kokushi part of the forecast stays as the tree gave it.
  const fK = TUNING.plainKokushi ? Math.min(winProb, node.f[draws] * (node.yaku.get('kokushi') ?? 0) * keep) : 0
  const hK = TUNING.plainKokushi ? Math.min(attack, node.h[draws] * node.kokushiPts * keep) : 0
  return { winProb: Math.min(0.95, (winProb - fK) * lift + fK), attack: (attack - hK) * lift + hK }
}

/**
 * What a hand still in play expects to pay at an exhaustive draw, as if it
 * were noten there. The tenpai value in the lookahead is the swing between
 * tenpai and noten, so together they give the real payment either way.
 */
function pushNotenLoss(view: View, curve: OpponentCurve, draws: number, winProb: number, dealInLater: number, tenpaiAtDraw: number): number {
  if (!TUNING.notenPay) return 0
  const n = Math.max(1, draws)
  const win = 1 - (1 - Math.min(0.95, winProb)) ** (1 / n)
  const dealIn = 1 - (1 - Math.min(0.9, dealInLater)) ** (1 / n)
  let alive = 1
  for (let t = 0; t < draws; t++) alive *= (curve.sigma[t] ?? 1) * (1 - win) * (1 - dealIn)
  return Math.max(alive, tenpaiAtDraw) * curve.drawPay * view.stakes.scale
}

/** The same for a folded hand, which is noten whenever the wall runs out. */
function foldNotenLoss(view: View, curve: OpponentCurve): number {
  return TUNING.notenPay ? curve.reachDraw * curve.drawPay * view.stakes.scale : 0
}

/** Points lost to opponents' tsumo if I fold and the hand runs its course. */
function foldTsumoLoss(curve: OpponentCurve, draws: number): number {
  let alive = 1
  let loss = 0
  for (let t = 0; t < draws; t++) {
    loss += alive * (curve.tsumoCost[t] ?? 0)
    alive *= curve.sigma[t] ?? 1
  }
  return loss
}

/** How dangerous a tile would be if an opponent attacked now: mean over opponents. */
function genericDanger(threats: Threat[], k: Kind): number {
  let sum = 0
  for (const t of threats) sum += t.hit[k]
  return sum / Math.max(1, threats.length)
}

/**
 * The tile that would go next if nothing useful is drawn, and how dangerous it
 * is. A hand whose spare tile is safe has an 安全牌 anzenpai in reserve.
 */
function reserveOf(threats: Threat[], counts: number[], melds: number, s: number): { tile: Kind | null; danger: number } {
  const std = melds > 0
  const shOf = (c: number[]): number => (std ? shantenStandard(c, melds) : shanten(c, 0))
  let tile: Kind | null = null
  let danger = Infinity
  for (let k = 0; k < 34; k++) {
    if (!counts[k]) continue
    counts[k]--
    // A spare tile: the hand is exactly as far from tenpai without it.
    const spare = shOf(counts) <= s
    counts[k]++
    if (!spare) continue
    const d = genericDanger(threats, k)
    if (d < danger) {
      danger = d
      tile = k
    }
  }
  return { tile, danger: tile === null ? 0 : danger }
}

/**
 * What folding costs after this discard: safe tiles run out. `costs` are my
 * remaining tiles' deal-in costs, safest first. The next one is needed about
 * seven times in ten and each one after that half as often: the hand may end
 * first, and the draw itself or a tile that has just passed is often safe.
 * Counting the discard being made now, that gives about 2, 1 and 0.5 forced
 * unsafe discards with 0, 1 and 2 genbutsu in hand, the figures nisi measured.
 * It is also why the safest tile goes first: a danger put off is often avoided.
 */
/**
 * What folding is worth from here: the tiles it will take, and the tsumo and
 * noten payments of a hand that runs its course. A fold that has to throw
 * live tiles may deal in, and then the later payments are not made; without
 * that, throwing a live tile now (which is given the same credit) looks
 * better than throwing it later.
 */
function foldValueOf(view: View, threats: Threat[], curve: OpponentCurve, costs: number[], draws: number): number {
  const worst = Math.max(1, threats.reduce((m, t) => Math.max(m, t.value), 0))
  const needed = Math.min(costs.length, 4, draws)
  let dealIn = 0
  let weight = 0.7
  for (let i = 0; i < needed; i++) {
    dealIn += Math.min(1, costs[i] / worst) * weight
    weight *= 0.5
  }
  return foldCost(costs, draws) - (1 - Math.min(1, dealIn)) * (foldTsumoLoss(curve, draws) + foldNotenLoss(view, curve))
}

function foldCost(costs: number[], draws: number): number {
  const needed = Math.min(costs.length, 4, draws)
  let value = 0
  let weight = 0.7
  for (let i = 0; i < needed; i++) {
    value -= costs[i] * weight
    weight *= 0.5
  }
  return value
}

function gradeOf(loss: number): GradeId {
  for (const g of GRADES) if (loss <= g.max) return g.id
  return 'blunder'
}

function altCache(setup: EvalSetup, plan: PlanEval): Map<string, Node> {
  const key = `alt:${plan.mode}:${plan.wantsToCall ? 1 : 0}:${plan.ctx.aka}:${TUNING.furiten ? (setup.gone ?? '') : ''}`
  let cache = setup.caches.get(key)
  if (!cache) {
    cache = new Map()
    setup.caches.set(key, cache)
  }
  return cache
}

interface BuildArgs {
  /** Look for 手変わり tegawari (costly: only for the contenders). */
  tegawari: boolean
  setup: EvalSetup
  /** 13 tiles kept. */
  counts: number[]
  tile: TileId
  riichi: boolean
  allowRiichiLater: boolean
  narrow: boolean
  akaAfter: number
  /** I am already in riichi (no choice, no fold). */
  locked: boolean
  /** How many shanten this discard gives up against the best available. */
  stepsBack: number
}

function buildCandidate(a: BuildArgs): Candidate {
  const { setup, counts } = a
  const k = kindOf(a.tile)
  // Throwing this tile matters for furiten only if the hand left behind could
  // come to wait on it: it keeps a copy, or a neighbour within two.
  let near = counts[k] > 0
  if (k < 27) for (let d = -2; d <= 2; d++) if (d !== 0 && k % 9 + d >= 0 && k % 9 + d <= 8 && counts[k + d] > 0) near = true
  setup.gone = near ? k : null
  const plan = evalPlans(setup, counts, a.akaAfter, { riichiNow: a.riichi, allowRiichiLater: a.allowRiichiLater, narrow: a.narrow })
  let cand = candidateFor(a, plan)
  if (TUNING.planByValue) {
    // The plan is chosen by the number the discard is graded on, with the far-hand
    // correction and tegawari in it, not by the lookahead's raw figure.
    for (const other of plan.others ?? []) {
      const alt = candidateFor(a, other)
      if (alt.ev > cand.ev) cand = alt
    }
  }
  setup.gone = null
  return cand
}

/** A discard valued under one plan for the hand it leaves. */
function candidateFor(a: BuildArgs, plan: PlanEval): Candidate {
  const { setup, counts } = a
  const { view, threats, draws } = setup
  const k = kindOf(a.tile)
  const node = plan.node
  const committed = a.riichi || a.locked
  let winProb = node.f[draws]
  let attack = node.h[draws]
  let tenpaiAtDraw = node.tp[draws]
  let stick = node.st[draws]
  let futureRisk = node.rk[draws]
  // 手変わり tegawari: draws that improve the hand without lowering shanten.
  let flex = 0
  let flexTiles = 0
  if (a.tegawari && !committed && node.shanten <= 4) {
    // Far from tenpai the swapped hands are scored on a narrower tree.
    const alt = node.shanten >= 3 ? { ...plan.ctx, beam: beamFor(node.shanten, true), cache: altCache(setup, plan) } : plan.ctx
    const teg = withTegawari(plan.ctx, counts, node, alt)
    flex = teg.h[draws] - attack
    flexTiles = teg.tiles
    winProb = teg.f[draws]
    attack = teg.h[draws]
    tenpaiAtDraw = teg.tp[draws]
    stick = teg.st[draws]
    futureRisk = teg.rk[draws]
  }
  let keep = 1
  if (a.stepsBack > 0) {
    keep = STEP_BACK_DISCOUNT[Math.min(8, node.shanten)] ** a.stepsBack
    winProb *= keep
    attack *= keep
    tenpaiAtDraw *= keep
    if (!TUNING.stepCosts) {
      stick *= keep
      futureRisk *= keep
    }
  }
  // Keyed to the shanten of the position, not of this discard, so that going
  // back a shanten is never rewarded by it.
  const lift = farLift(setup, node.shanten - a.stepsBack)
  ;({ winProb, attack } = lifted(node, draws, lift, winProb, attack, keep))
  const risk = riskOf(view, threats, k, isAka(a.tile))

  // Pushing on: every later discard is a tile I did not choose.
  const curve = opponentCurve(view, threats, draws, a.riichi)
  const dealInLater = futureRisk / Math.max(1, threats.reduce((m, t) => Math.max(m, t.value), 0))
  const pushValue =
    attack + tenpaiAtDraw * plan.ctx.tenpaiValue - futureRisk - stick - pushTsumoLoss(curve, draws, winProb, dealInLater) - pushNotenLoss(view, curve, draws, winProb, dealInLater, tenpaiAtDraw)

  // Folding: I need a safe tile for about half the remaining turns (the rest I draw one).
  const hand: Kind[] = []
  for (let j = 0; j < 34; j++) for (let c = 0; c < counts[j]; c++) hand.push(j)
  const costs = hand.map((j) => riskCost(view, threats, j)).sort((x, y) => x - y)
  const quietCurve = opponentCurve(view, threats, draws, false)
  const foldValue = foldValueOf(view, threats, quietCurve, costs, draws)

  const reserve = reserveOf(threats, counts, setup.melds.length, node.shanten)
  const existing = threats.reduce((m, t) => Math.max(m, t.tenpai), 0)
  const avgValue = threats.reduce((s, t) => s + t.value, 0) / Math.max(1, threats.length)
  const reserveCost = committed ? 0 : threatSoon(view.turn) * (1 - existing) * reserve.danger * avgValue * TUNING.reserveWeight

  const canFold = !committed
  // The lookahead itself may have decided the hand is not worth carrying on with.
  const gaveUp = canFold && attack <= 0 && tenpaiAtDraw <= 0
  const folding = canFold && (gaveUp || foldValue > pushValue)
  const tail = folding ? foldValue : pushValue
  const ev = -risk.cost + (1 - risk.prob) * tail - reserveCost

  return {
    tile: a.tile,
    kind: k,
    aka: isAka(a.tile),
    riichi: a.riichi,
    mode: plan.mode,
    wantsToCall: plan.wantsToCall,
    plan: folding ? 'fold' : 'push',
    shanten: node.shanten,
    ukeire: node.ukeire,
    accept: node.accept,
    node,
    winProb,
    winPoints: winProb > 1e-6 ? attack / winProb : 0,
    attack,
    tenpaiAtDraw,
    risks: risk.lines,
    dealIn: risk.prob,
    dealInCost: risk.cost,
    futureRisk,
    stick,
    flex,
    flexTiles,
    refined: a.tegawari,
    stepsBack: a.stepsBack,
    reserve: reserveCost,
    reserveTile: reserve.tile,
    pushValue,
    foldValue,
    ev,
    loss: 0,
    grade: 'best',
  }
}

function finalize(cands: Candidate[]): Candidate[] {
  cands.sort((a, b) => b.ev - a.ev)
  const top = cands[0].ev
  for (const c of cands) {
    c.loss = top - c.ev
    c.grade = gradeOf(c.loss)
  }
  return cands
}

/** Evaluate every discard (and riichi) available on my turn. */
export function analyzeTurn(obs: Observation, opts: TurnOptions): TurnAnalysis {
  const t0 = performance.now()
  const view = makeView(obs)
  const threats = assessThreats(view, TUNING.quietTenpai)
  const setup: EvalSetup = {
    view,
    threats,
    root: view.counts,
    melds: view.melds,
    draws: view.drawsLeft,
    caches: new Map(),
    yakuhai: yakuhaiKinds(view),
  }
  const locked = obs.riichi[view.me] > 0
  const std = view.meldCount > 0

  // One candidate per distinct tile face (a red five is its own face).
  const seen = new Set<string>()
  const tiles: TileId[] = []
  for (const t of opts.discards) {
    const key = `${kindOf(t)}${isAka(t) ? 'r' : ''}`
    if (seen.has(key)) continue
    seen.add(key)
    tiles.push(t)
  }
  const counts = view.counts.slice()
  const shantens = tiles.map((t) => {
    counts[kindOf(t)]--
    const s = std ? shantenStandard(counts, view.meldCount) : shanten(counts, 0)
    counts[kindOf(t)]++
    return s
  })
  const minShanten = Math.min(...shantens)
  // How far each discard goes back. A hand may be counted more than one way
  // (ordinary, 七対子 chiitoitsu, 国士無双 kokushi); a discard that keeps the
  // ordinary hand as close as it can be has not gone back just because one
  // of the other counts was lower.
  const stds = tiles.map((t) => {
    counts[kindOf(t)]--
    const s = shantenStandard(counts, view.meldCount)
    counts[kindOf(t)]++
    return s
  })
  const minStd = Math.min(...stds)
  const steps = shantens.map((s, i) => (TUNING.formSteps ? Math.min(s - minShanten, stds[i] - minStd) : s - minShanten))
  const riichiKinds = new Set(opts.riichiDiscards.map(kindOf))
  const canRiichiLater = view.menzen && obs.scores[view.me] >= 1000

  const build = (tile: TileId, i: number, refine: boolean): Candidate[] => {
    const k = kindOf(tile)
    const kept = view.counts.slice()
    kept[k]--
    const akaAfter = view.akaInHand - (isAka(tile) ? 1 : 0)
    // A discard that goes back a shanten is first scored on a narrow tree, which
    // flatters it a little; if that makes it a contender it is scored in full.
    const back = steps[i] > 0
    const narrow = back && !refine
    const tegawari = refine && !back
    const base = { setup, counts: kept, tile, narrow, akaAfter, locked, allowRiichiLater: canRiichiLater, tegawari, stepsBack: steps[i] }
    if (riichiKinds.has(k)) return [buildCandidate({ ...base, riichi: true }), buildCandidate({ ...base, riichi: false })]
    return [buildCandidate({ ...base, riichi: false })]
  }
  // First pass on cheap settings; then refine the contenders, which is where it can matter.
  let cands: Candidate[] = tiles.flatMap((tile, i) => build(tile, i, false))
  const ranked = [...cands].sort((a, b) => b.ev - a.ev)
  const contenders = new Set([
    ...ranked.filter((c) => (TUNING.formSteps ? c.stepsBack === 0 : c.shanten === minShanten)).slice(0, TUNING.refineAll ? 14 : 5).map((c) => c.tile),
    ...ranked.slice(0, 4).map((c) => c.tile),
  ])
  // The full tree goes in a fresh cache so nodes from the narrow pass are not reused.
  setup.caches = new Map()
  cands = tiles.flatMap((tile, i) => (contenders.has(tile) ? build(tile, i, true) : cands.filter((c) => c.tile === tile)))
  finalize(cands)

  // カン kan: weighed against the best discard.
  const kans: KanChoice[] = []
  for (const k of opts.ankan) {
    const tiles = obs.hand.filter((t) => kindOf(t) === k)
    const kept = view.counts.slice()
    kept[k] -= 4
    kans.push(evalKan(view, threats, 'ankan', k, kept, [...view.melds, { type: 'ankan', tiles, called: null, from: null }], view.akaInHand, canRiichiLater, minShanten))
  }
  for (const t of opts.kakan) {
    const k = kindOf(t)
    const kept = view.counts.slice()
    kept[k] -= 1
    const melds = view.melds.map((m): Meld => (m.type === 'pon' && kindOf(m.tiles[0]) === k ? { ...m, type: 'kakan', tiles: [...m.tiles, t] } : m))
    kans.push(evalKan(view, threats, 'kakan', k, kept, melds, view.akaInHand, canRiichiLater, minShanten))
  }
  kans.sort((a, b) => b.ev - a.ev)
  const top = Math.max(cands[0].ev, kans.length ? kans[0].ev : -Infinity)
  for (const c of cands) {
    c.loss = top - c.ev
    c.grade = gradeOf(c.loss)
  }
  for (const k of kans) {
    k.loss = top - k.ev
    k.grade = gradeOf(k.loss)
  }

  let tsumo: TurnAnalysis['tsumo'] = null
  if (opts.canTsumo) tsumo = { points: 0 }
  return {
    view,
    threats,
    candidates: cands,
    best: cands[0],
    kans,
    kanBest: kans.length > 0 && kans[0].ev > cands[0].ev,
    tsumo,
    shanten: minShanten,
    ms: performance.now() - t0,
  }
}

/**
 * A kan gives one extra draw (from the dead wall), locks four tiles into a
 * set, and turns over a new dora indicator for everyone. The hand left after
 * it is valued with one more draw than usual; the new dora raises my own
 * winnings and what every opponent's hand would cost me.
 */
function evalKan(
  view: View,
  threats: Threat[],
  type: KanChoice['type'],
  kind: Kind,
  kept: number[],
  melds: Meld[],
  aka: number,
  allowRiichiLater: boolean,
  shantenBefore: number,
): KanChoice {
  const richer = threats.map((t) => ({ ...t, value: t.value * (t.kind === 'riichi' ? KAN_DORA.riichi : KAN_DORA.other) }))
  const value = (th: Threat[]): Candidate =>
    buildStay({ view, threats: th, root: kept, melds, draws: view.drawsLeft + 1, caches: new Map(), yakuhai: yakuhaiKinds(view) }, kept.slice(), aka, allowRiichiLater)
  const plain = value(threats)
  const stay = value(richer)
  const open = melds.some((m) => m.type !== 'ankan')
  const doraGain = stay.plan === 'push' ? ((open ? KAN_DORA.ownOpen : KAN_DORA.ownClosed) - 1) * stay.attack : 0
  const chankan = type === 'kakan' ? riskOf(view, threats, kind, false).cost : 0
  return {
    type,
    kind,
    stay,
    shantenBefore,
    shantenAfter: stay.shanten,
    doraGain,
    doraCost: Math.max(0, plain.ev - stay.ev),
    chankan,
    ev: stay.ev + doraGain - chankan,
    loss: 0,
    grade: 'best',
  }
}

// ------------------------------------------------------------------ calls

export interface CallChoice {
  action: 'pass' | 'pon' | 'chii' | 'minkan' | 'ron'
  /** Tiles taken from my hand for the call. */
  tiles: TileId[]
  /** For pon / chii: the best discard afterwards, fully evaluated. */
  follow: Candidate | null
  /** For pass: the hand as it stands. */
  stay: Candidate | null
  ev: number
  loss: number
  grade: GradeId
  shanten: number
  ukeire: number
  winProb: number
  winPoints: number
  mode: Mode
  /** For 大明槓 daiminkan: the parts of its value. */
  kan?: KanChoice
}

export interface CallAnalysis {
  view: View
  threats: Threat[]
  tile: TileId
  from: number
  choices: CallChoice[]
  best: CallChoice
  ms: number
}

/** Evaluate answering a discard: ron, pon, chii, kan or pass. */
export function analyzeCall(obs: Observation, call: CallOptions): CallAnalysis {
  const t0 = performance.now()
  const view = makeView(obs)
  const threats = assessThreats(view, TUNING.quietTenpai)
  const called = kindOf(call.tile)
  const choices: CallChoice[] = []
  const canRiichiLater = view.menzen && obs.scores[view.me] >= 1000

  let passLift: number | undefined
  // Pass: keep these 13 tiles. The offered tile is about to become visible.
  const liveAfter = view.live.slice()
  const passView: View = { ...view, live: liveAfter }
  {
    const setup: EvalSetup = { view: passView, threats, root: view.counts, melds: view.melds, draws: view.drawsLeft, caches: new Map(), yakuhai: yakuhaiKinds(view) }
    const stay = buildStay(setup, view.counts.slice(), view.akaInHand, canRiichiLater)
    choices.push(choiceOf('pass', [], null, stay))
    // farHand=2: a call is judged with the correction of the hand as it is
    // now, so the correction never decides between calling and passing.
    if (TUNING.farHand === 2) passLift = farLift(setup, stay.shanten)
  }

  const addCall = (action: 'pon' | 'chii', pair: [TileId, TileId]): void => {
    const hand = obs.hand.filter((t) => t !== pair[0] && t !== pair[1])
    const meld: Meld = { type: action, tiles: [...pair, call.tile], called: call.tile, from: call.from }
    const melds = [...view.melds, meld]
    const root = new Array<number>(34).fill(0)
    for (const t of hand) root[kindOf(t)]++
    const banned = [called]
    if (action === 'chii') {
      const [a, b] = pair.map(kindOf).sort((x, y) => x - y)
      if (a === called + 1 && (called % 9) + 3 <= 8) banned.push(called + 3)
      if (b === called - 1 && (called % 9) - 3 >= 0) banned.push(called - 3)
    }
    const akaTotal = view.akaInHand + (isAka(call.tile) ? 1 : 0)
    const setup: EvalSetup = { view: passView, threats, root, melds, draws: view.drawsLeft, caches: new Map(), yakuhai: yakuhaiKinds(view), lift: passLift }
    const seen = new Set<string>()
    const cands: Candidate[] = []
    const shs: { tile: TileId; s: number }[] = []
    for (const t of hand) {
      const k = kindOf(t)
      if (banned.includes(k)) continue
      const key = `${k}${isAka(t) ? 'r' : ''}`
      if (seen.has(key)) continue
      seen.add(key)
      root[k]--
      shs.push({ tile: t, s: shantenStandard(root, melds.length) })
      root[k]++
    }
    if (shs.length === 0) return
    const min = Math.min(...shs.map((x) => x.s))
    for (const { tile, s } of shs) {
      const kept = root.slice()
      kept[kindOf(tile)]--
      cands.push(
        buildCandidate({
          setup,
          counts: kept,
          tile,
          riichi: false,
          allowRiichiLater: false,
          narrow: s > min,
          akaAfter: akaTotal - (isAka(tile) ? 1 : 0),
          locked: false,
          tegawari: false,
          stepsBack: s - min,
        }),
      )
    }
    finalize(cands)
    choices.push(choiceOf(action, pair, cands[0], null))
  }

  for (const pair of call.pon) addCall('pon', pair)
  for (const pair of call.chii) addCall('chii', pair)
  if (call.minkan) {
    // 大明槓 daiminkan: three from the hand and the discard. It opens the hand.
    const tiles = obs.hand.filter((t) => kindOf(t) === called)
    const kept = view.counts.slice()
    kept[called] -= 3
    const melds: Meld[] = [...view.melds, { type: 'minkan', tiles: [...tiles, call.tile], called: call.tile, from: call.from }]
    const pass = choices[0]
    const kan = evalKan(passView, threats, 'minkan', called, kept, melds, view.akaInHand + (isAka(call.tile) ? 1 : 0), false, pass.shanten)
    choices.push({ ...choiceOf('minkan', [], null, kan.stay), ev: kan.ev, kan })
  }
  if (call.ron) {
    choices.push({
      action: 'ron',
      tiles: [],
      follow: null,
      stay: null,
      ev: 1e6,
      loss: 0,
      grade: 'best',
      shanten: -1,
      ukeire: 0,
      winProb: 1,
      winPoints: 0,
      mode: 'dama',
    })
  }
  if (TUNING.callMargin) for (const c of choices) if (c.action === 'pon' || c.action === 'chii' || c.action === 'minkan') c.ev -= TUNING.callMargin * view.stakes.scale
  choices.sort((a, b) => b.ev - a.ev)
  const top = choices[0].ev
  for (const c of choices) {
    c.loss = top - c.ev
    c.grade = gradeOf(c.loss)
  }
  return { view, threats, tile: call.tile, from: call.from, choices, best: choices[0], ms: performance.now() - t0 }
}

function choiceOf(action: CallChoice['action'], tiles: TileId[], follow: Candidate | null, stay: Candidate | null): CallChoice {
  const c = (follow ?? stay)!
  return {
    action,
    tiles,
    follow,
    stay,
    ev: c.ev,
    loss: 0,
    grade: 'best',
    shanten: c.shanten,
    ukeire: c.ukeire,
    winProb: c.winProb,
    winPoints: c.winPoints,
    mode: c.mode,
  }
}

/**
 * A hand that makes no discard now: passing on a call, or sitting after a kan
 * before the replacement tile. If it is tenpai and closed it may declare
 * riichi with its next discard, so it is valued both ways and the better kept.
 */
function buildStay(setup: EvalSetup, counts: number[], aka: number, allowRiichiLater: boolean): Candidate {
  const quiet = stayAs(setup, counts, aka, allowRiichiLater, false)
  const closed = setup.melds.every((m) => m.type === 'ankan')
  if (quiet.shanten !== 0 || !closed || !allowRiichiLater || setup.view.obs.riichi[setup.view.me] > 0) return quiet
  const loud = stayAs(setup, counts, aka, allowRiichiLater, true)
  return loud.ev > quiet.ev ? loud : quiet
}

function stayAs(setup: EvalSetup, counts: number[], aka: number, allowRiichiLater: boolean, riichiNext: boolean): Candidate {
  const plan = evalPlans(setup, counts, aka, { riichiNow: riichiNext, allowRiichiLater, narrow: false })
  const first = stayFor(setup, counts, plan, riichiNext)
  if (!TUNING.planByValue) return first
  let best = first
  for (const other of plan.others ?? []) {
    const alt = stayFor(setup, counts, other, riichiNext)
    if (alt.ev > best.ev) best = alt
  }
  return best
}

function stayFor(setup: EvalSetup, counts: number[], plan: PlanEval, riichiNext: boolean): Candidate {
  const { view, threats, draws } = setup
  const node = plan.node
  const lift = farLift(setup, node.shanten)
  const { winProb, attack } = lifted(node, draws, lift, node.f[draws], node.h[draws])
  const tenpaiAtDraw = node.tp[draws]
  const curve = opponentCurve(view, threats, draws, riichiNext)
  const locked = view.obs.riichi[view.me] > 0 || riichiNext
  const futureRisk = node.rk[draws]
  const dealInLater = futureRisk / Math.max(1, threats.reduce((m, t) => Math.max(m, t.value), 0))
  const pushValue =
    attack + tenpaiAtDraw * plan.ctx.tenpaiValue - futureRisk - node.st[draws] - pushTsumoLoss(curve, draws, winProb, dealInLater) - pushNotenLoss(view, curve, draws, winProb, dealInLater, tenpaiAtDraw)
  const hand: Kind[] = []
  for (let j = 0; j < 34; j++) for (let c = 0; c < counts[j]; c++) hand.push(j)
  const costs = hand.map((j) => riskCost(view, threats, j)).sort((x, y) => x - y)
  const foldValue = foldValueOf(view, threats, curve, costs, draws)
  const folding = !locked && ((attack <= 0 && tenpaiAtDraw <= 0) || foldValue > pushValue)
  const ev = folding ? foldValue : pushValue
  return {
    tile: -1,
    kind: -1,
    aka: false,
    riichi: riichiNext,
    mode: plan.mode,
    wantsToCall: plan.wantsToCall,
    plan: folding ? 'fold' : 'push',
    shanten: node.shanten,
    ukeire: node.ukeire,
    accept: node.accept,
    node,
    winProb,
    winPoints: winProb > 1e-6 ? attack / winProb : 0,
    attack,
    tenpaiAtDraw,
    risks: [],
    dealIn: 0,
    dealInCost: 0,
    futureRisk,
    stick: node.st[draws],
    flex: 0,
    flexTiles: 0,
    refined: false,
    stepsBack: 0,
    reserve: 0,
    reserveTile: null,
    pushValue,
    foldValue,
    ev,
    loss: 0,
    grade: 'best',
  }
}

/** The evaluator's first choice on a turn: a kan if that is worth more than any discard. */
export function bestTurnAction(a: TurnAnalysis, opts: TurnOptions): TurnAction {
  if (a.kanBest) {
    const k = a.kans[0]
    const added = opts.kakan.find((t) => kindOf(t) === k.kind)
    return k.type === 'ankan' || added === undefined ? { type: 'ankan', kind: k.kind } : { type: 'kakan', tile: added }
  }
  return { type: 'discard', tile: a.best.tile, riichi: a.best.riichi }
}

/** The evaluator's first choice when a tile is on offer. */
export function bestCallAction(a: CallAnalysis): CallAction {
  const b = a.best
  if (b.action === 'pon' || b.action === 'chii') return { type: b.action, tiles: [b.tiles[0], b.tiles[1]] }
  if (b.action === 'minkan') return { type: 'minkan' }
  if (b.action === 'ron') return { type: 'ron' }
  return { type: 'pass' }
}
